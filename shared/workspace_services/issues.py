from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field

from shared.auth.foundation.store import transaction
from .common import audit, require, scope

router = APIRouter(prefix="/api/v1/issues")
Priority = Literal["low", "normal", "high", "critical"]
Status = Literal["open", "in_progress", "resolved", "closed"]
TRANSITIONS = {
    "open": {"in_progress"},
    "in_progress": {"open", "resolved"},
    "resolved": {"open", "closed"},
    "closed": {"open"},
}


class Payload(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class IssueDraft(Payload):
    title: str = Field(min_length=1, max_length=160)
    details: str = Field(default="", max_length=6000)
    priority: Priority = "normal"
    asset_id: UUID | None = None
    attachment_id: UUID | None = None
    compliance_id: UUID | None = None
    maintenance_id: UUID | None = None
    message_id: UUID | None = None
    private: bool = False


class Issue(IssueDraft):
    request_key: UUID


class Update(Payload):
    expected_revision: int = Field(ge=0)
    status: Status | None = None
    priority: Priority | None = None
    assignee: UUID | None = None


class Comment(Payload):
    request_key: UUID
    body: str = Field(min_length=1, max_length=4000)


def create(db, ctx, data):
    private = data.private or data.message_id is not None
    row = db.execute(
        """insert into issues.tickets
        (tenant_id,workspace_id,reporter,request_key,title,details,priority,private,asset_id,attachment_id,compliance_id,maintenance_id,message_id)
        values(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
        on conflict(tenant_id,workspace_id,reporter,request_key) do nothing returning *""",
        (
            ctx["tenant_id"],
            ctx["workspace_id"],
            ctx["user_id"],
            data.request_key,
            data.title,
            data.details,
            data.priority,
            private,
            data.asset_id,
            data.attachment_id,
            data.compliance_id,
            data.maintenance_id,
            data.message_id,
        ),
    ).fetchone()
    if row:
        audit(db, "issue.opened", row["id"])
        return row
    existing = db.execute(
        "select * from issues.tickets where reporter=identity.actor() and request_key=%s",
        (data.request_key,),
    ).fetchone()
    if (
        not existing
        or any(
            existing[k] != getattr(data, k)
            for k in (
                "title",
                "details",
                "asset_id",
                "attachment_id",
                "compliance_id",
                "maintenance_id",
                "message_id",
            )
        )
        or existing["private"] != private
    ):
        raise HTTPException(409, "Issue request key was already used")
    return existing


@router.get("")
def list_issues(
    request: Request,
    query: str = Query("", max_length=120),
    status: Status | None = None,
    priority: Priority | None = None,
    mine: bool = False,
):
    with transaction(request.state.audit_id) as db:
        scope(db, request)
        return db.execute(
            """select * from issues.tickets
            where (%s::text is null or status=%s) and (%s::text is null or priority=%s)
            and (not %s or reporter=identity.actor() or assignee=identity.actor())
            and (strpos(lower(title),lower(%s))>0 or strpos(lower(details),lower(%s))>0)
            order by updated_at desc,id limit 100""",
            (status, status, priority, priority, mine, query.strip(), query.strip()),
        ).fetchall()


@router.get("/assignees")
def assignees(request: Request):
    with transaction(request.state.audit_id) as db:
        scope(db, request)
        return db.execute("select * from issues.assignable()").fetchall()


@router.post("", status_code=201)
def open_issue(request: Request, body: Issue):
    with transaction(request.state.audit_id) as db:
        return create(db, scope(db, request), body)


@router.get("/{issue}")
def inspect(request: Request, issue: UUID):
    with transaction(request.state.audit_id) as db:
        scope(db, request)
        row = require(
            db.execute("select * from issues.tickets where id=%s", (issue,)).fetchone()
        )
        attachment = None
        if row["attachment_id"]:
            attachment = db.execute(
                """select document_id,id as version_id,filename from knowledge.versions
                where id=%s""",
                (row["attachment_id"],),
            ).fetchone()
        return {
            **row,
            "attachment": attachment,
            "comments": db.execute(
                "select * from issues.comments where issue_id=%s order by created_at desc,id limit 60",
                (issue,),
            ).fetchall(),
            "activity": db.execute(
                "select * from issues.activity where issue_id=%s order by id desc limit 80",
                (issue,),
            ).fetchall(),
        }


@router.patch("/{issue}")
def update(request: Request, issue: UUID, body: Update):
    with transaction(request.state.audit_id) as db:
        ctx = scope(db, request)
        row = require(
            db.execute(
                "select * from issues.tickets where id=%s for update", (issue,)
            ).fetchone()
        )
        if row["revision"] != body.expected_revision:
            raise HTTPException(409, "Issue was updated. Reload before retrying.")
        admin = "organization.manage" in ctx["permissions"]
        if ctx["user_id"] not in (row["reporter"], row["assignee"]) and not admin:
            raise HTTPException(403, "Issue update denied")
        assignee = row["assignee"]
        if "assignee" in body.model_fields_set:
            if not admin and (
                row["reporter"] != ctx["user_id"]
                or body.assignee not in (None, ctx["user_id"])
            ):
                raise HTTPException(
                    403,
                    "Assignment requires issue ownership or organization administration",
                )
            if row["private"] and body.assignee not in (None, row["reporter"]):
                raise HTTPException(
                    422, "Private evidence cannot be assigned to another user"
                )
            if (
                body.assignee
                and not db.execute(
                    "select id from issues.assignable(%s)", (body.assignee,)
                ).fetchone()
            ):
                raise HTTPException(422, "Assignee is not an active member")
            assignee = body.assignee
        status = body.status or row["status"]
        priority = body.priority or row["priority"]
        if status != row["status"] and status not in TRANSITIONS[row["status"]]:
            raise HTTPException(422, "Invalid issue status transition")
        if (status, priority, assignee) == (
            row["status"],
            row["priority"],
            row["assignee"],
        ):
            return row
        result = require(
            db.execute(
                """update issues.tickets
            set status=%s,priority=%s,assignee=%s,revision=revision+1,updated_at=now()
            where id=%s returning *""",
                (status, priority, assignee, issue),
            ).fetchone()
        )
        audit(db, "issue.updated", issue)
        return result


@router.post("/{issue}/comments", status_code=201)
def comment(request: Request, issue: UUID, body: Comment):
    with transaction(request.state.audit_id) as db:
        ctx = scope(db, request)
        require(
            db.execute("select id from issues.tickets where id=%s", (issue,)).fetchone()
        )
        previous = db.execute(
            """insert into issues.comments(tenant_id,workspace_id,issue_id,author,request_key,body)
            values(%s,%s,%s,%s,%s,%s) on conflict(issue_id,author,request_key) do nothing returning *""",
            (
                ctx["tenant_id"],
                ctx["workspace_id"],
                issue,
                ctx["user_id"],
                body.request_key,
                body.body,
            ),
        ).fetchone()
        if previous:
            audit(db, "issue.comment", issue)
            return previous
        row = require(
            db.execute(
                """select * from issues.comments where issue_id=%s and author=identity.actor() and request_key=%s""",
                (issue, body.request_key),
            ).fetchone()
        )
        if row["body"] != body.body:
            raise HTTPException(409, "Comment request key was already used")
        return row
