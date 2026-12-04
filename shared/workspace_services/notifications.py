import os
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field

from shared.auth.foundation.store import transaction
from .common import require, scope

router = APIRouter(prefix="/api/v1/notifications")
Kind = Literal[
    "ingestion",
    "compliance",
    "maintenance",
    "approval",
    "integration",
    "membership",
    "assignment",
    "ticket_status",
]
PRESENTATION = {
    "ingestion": ("Document indexed", "/workspace/documents"),
    "compliance": ("Compliance assessment opened", "/workspace/compliance"),
    "maintenance": ("Candidate maintenance anomaly", "/workspace/maintenance"),
    "approval": ("Workflow approval requested", "/workspace/integrations?view=runs"),
    "integration": ("Source synchronization failed", "/workspace/integrations"),
    "membership": ("Organization membership active", "/workspace"),
    "assignment": ("Issue assigned to you", "/workspace/issues"),
    "ticket_status": ("Issue status changed", "/workspace/issues"),
}


class Preferences(BaseModel):
    model_config = ConfigDict(extra="forbid")
    muted: list[Kind] = Field(default_factory=list, max_length=len(PRESENTATION))
    email_enabled: bool | None = None


def email_available():
    return os.getenv("AXIOS_NOTIFICATION_EMAIL_ENABLED") == "1"


@router.get("")
def inbox(
    request: Request, unread: bool = False, limit: int = Query(100, ge=1, le=100)
):
    with transaction(request.state.audit_id) as db:
        scope(db, request)
        rows = db.execute(
            """select n.id,kind,severity,delivered_at,read_at,subject_id,d.state as email_state,d.attempts as email_attempts
            from notify.inbox n left join notify.deliveries d on d.inbox_id=n.id
            where (not %s or read_at is null) order by delivered_at desc,n.id limit %s""",
            (unread, limit),
        ).fetchall()
        for row in rows:
            row["title"], row["href"] = PRESENTATION[row["kind"]]
            if row["kind"] in ("assignment", "ticket_status"):
                row["href"] += "?issue=" + str(row["subject_id"])
            row["channel"] = "in_app"
        return {
            "notifications": rows,
            "unread": db.execute(
                "select count(*) as value from notify.inbox where read_at is null"
            ).fetchone()["value"],
        }


@router.patch("/{notice}/read")
def mark_read(request: Request, notice: UUID):
    with transaction(request.state.audit_id) as db:
        scope(db, request)
        return require(
            db.execute(
                "update notify.inbox set read_at=coalesce(read_at,now()) where id=%s returning id,read_at",
                (notice,),
            ).fetchone()
        )


@router.post("/read-all")
def mark_all(request: Request):
    with transaction(request.state.audit_id) as db:
        scope(db, request)
        return {
            "marked": db.execute(
                "update notify.inbox set read_at=now() where read_at is null"
            ).rowcount
        }


@router.get("/preferences")
def get_preferences(request: Request):
    with transaction(request.state.audit_id) as db:
        scope(db, request)
        row = db.execute(
            "select muted,email_enabled from notify.preferences"
        ).fetchone()
        return {
            **(row or {"muted": [], "email_enabled": False}),
            "email_available": email_available(),
        }


@router.put("/preferences")
def preferences(request: Request, body: Preferences):
    if body.email_enabled and not email_available():
        raise HTTPException(503, "Email delivery is unavailable")
    with transaction(request.state.audit_id) as db:
        ctx = scope(db, request)
        return db.execute(
            """insert into notify.preferences(tenant_id,workspace_id,recipient,muted,email_enabled)
            values(%s,%s,%s,%s,coalesce(%s::boolean,false)) on conflict(tenant_id,workspace_id,recipient)
            do update set muted=excluded.muted,email_enabled=coalesce(%s::boolean,notify.preferences.email_enabled)
            returning muted,email_enabled""",
            (
                ctx["tenant_id"],
                ctx["workspace_id"],
                ctx["user_id"],
                sorted(set(body.muted)),
                body.email_enabled,
                body.email_enabled,
            ),
        ).fetchone()
