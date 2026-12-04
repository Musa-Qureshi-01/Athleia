"""Governed MCP tool access and approval-gated workflows."""

from datetime import datetime, timedelta, timezone
import json
import re
from secrets import token_urlsafe
from typing import Literal
from uuid import UUID, uuid4, uuid5

import httpx
from fastapi import APIRouter, HTTPException, Request, Response
from psycopg.types.json import Jsonb
from pydantic import Field, ValidationError

from shared.auth.foundation import limits
from shared.auth.foundation.provider import Session
from shared.auth.foundation.store import context, transaction
from shared.workspace_services import issues
from . import metadata, tools
from .boundary import Payload, record, require, scope, set_workspace, sha
from .connectors import sync_source
from .tools import ToolName

router = APIRouter(prefix="/api/v1/integrations")
ActionName = Literal[
    "search", "documents", "knowledge_graph", "assets", "sync_source", "create_issue"
]
APPROVAL_ACTIONS = {"sync_source", "create_issue"}


class Grant(Payload):
    tools: list[ToolName] = Field(min_length=1, max_length=4)


class Invocation(Payload):
    tool: tools.ToolName | None = None
    arguments: dict = Field(default_factory=dict, max_length=4)


class Action(Payload):
    tool: ActionName
    arguments: dict = Field(default_factory=dict, max_length=4)


class Plan(Payload):
    request_id: UUID
    steps: list[Action] = Field(min_length=1, max_length=4)


class Approval(Payload):
    step: int = Field(ge=0, le=3)
    argument_digest: str = Field(pattern=r"^[0-9a-f]{64}$")


@router.get("/mcp")
def mcp_status(request: Request):
    with transaction(request.state.audit_id) as db:
        ctx = scope(db, request)
        result = {
            "servers": db.execute(
                "select id,label,transport from integrations.mcp_servers"
            ).fetchall(),
            "tools": tools.catalog(ctx),
            "grants": db.execute(
                "select id,server_id,tools,expires_at,revoked_at,created_at from integrations.mcp_grants order by created_at desc limit 30"
            ).fetchall(),
        }
    try:
        with httpx.Client(
            timeout=0.6, trust_env=False, follow_redirects=False
        ) as client:
            result["transport_reachable"] = (
                client.get("http://127.0.0.1:8011/health").status_code == 200
            )
    except httpx.HTTPError:
        result["transport_reachable"] = False
    return result


@router.post("/mcp/grants", status_code=201)
def grant(request: Request, body: Grant):
    with transaction(request.state.audit_id) as db:
        ctx = scope(db, request)
        selected = list(dict.fromkeys(body.tools))
        if not set(selected).issubset(tools.allowed(ctx)):
            raise HTTPException(403, "One or more tools are unavailable to this user")
        session = request.state.session
        raw = "axm_" + token_urlsafe(32)
        expiry = min(
            datetime.fromtimestamp(session.expires, timezone.utc),
            datetime.now(timezone.utc) + timedelta(minutes=30),
        )
        grant_id = uuid4()
        db.execute(
            """insert into integrations.mcp_grants
            (id,tenant_id,workspace_id,owner_id,server_id,digest,session_id,issuer,subject,tools,expires_at)
            values(%s,%s,%s,%s,'axios',%s,%s,%s,%s,%s,%s)""",
            (
                grant_id,
                ctx["tenant_id"],
                ctx["workspace_id"],
                ctx["user_id"],
                sha(raw),
                session.sid,
                session.issuer,
                session.subject,
                selected,
                expiry,
            ),
        )
        record(db, "mcp.grant.created", grant_id)
        return {"id": grant_id, "token": raw, "expires_at": expiry, "tools": selected}


@router.delete("/mcp/grants/{grant_id}", status_code=204)
def revoke_grant(request: Request, grant_id: UUID):
    with transaction(request.state.audit_id) as db:
        scope(db, request)
        require(
            db.execute(
                "update integrations.mcp_grants set revoked_at=coalesce(revoked_at,now()) where id=%s returning id",
                (grant_id,),
            ).fetchone()
        )
        record(db, "mcp.grant.revoked", grant_id)
    return Response(status_code=204)


@router.post("/mcp/dispatch")
def dispatch(request: Request, body: Invocation):
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    if scheme.lower() != "bearer" or not re.fullmatch(r"axm_[A-Za-z0-9_-]{43}", token):
        raise HTTPException(401, "MCP access token required")
    def resolve(db, admission=False):
        grant = db.execute(
            "select * from integrations.resolve_grant(%s)", (sha(token),)
        ).fetchone()
        if not grant:
            raise HTTPException(401, "MCP access token expired or revoked")
        session = Session(
            "organizational", grant["issuer"], grant["subject"], grant["session_id"], 0
        )
        ctx = context(
            db, session, grant["tenant_id"], workspace_id=grant["workspace_id"]
        )
        set_workspace(db, ctx)
        if admission:
            limits.enforce(
                db, [("principal", ctx["user_id"]), ("organization", ctx["tenant_id"])]
            )
        visible_tools = set(grant["tools"]) & set(tools.allowed(ctx))
        if body.tool is not None and body.tool not in visible_tools:
            raise HTTPException(403, "Tool access denied")
        return grant, ctx, visible_tools

    with transaction(request.state.audit_id) as db:
        grant, ctx, visible_tools = resolve(db, admission=True)
        if body.tool is None:
            return {
                "tools": [
                    entry
                    for entry in tools.catalog(ctx)
                    if entry["name"] in visible_tools
                ]
            }
        if body.tool not in tools.METADATA_OPERATIONS:
            result = tools.invoke(db, ctx, body.tool, body.arguments)
            record(db, "mcp.tool." + body.tool, grant["id"])
            return result
        ciphertext = metadata.credential(db, ctx)
    result = metadata.execute(ctx, tools.metadata_query(body.tool, body.arguments), ciphertext)
    with transaction(request.state.audit_id) as db:
        grant, current, _ = resolve(db)
        metadata.verify_read(db, current, ciphertext)
        record(db, "mcp.tool." + body.tool, grant["id"])
    return result


def normalize_action(action):
    if action.tool == "create_issue":
        try:
            data = issues.IssueDraft.model_validate(action.arguments)
        except ValidationError:
            raise HTTPException(422, "Invalid issue workflow arguments") from None
        return {"tool": action.tool, "arguments": data.model_dump(mode="json")}
    if action.tool == "sync_source":
        if set(action.arguments) != {"source_id"}:
            raise HTTPException(422, "A sync action requires one source_id")
        try:
            return {
                "tool": action.tool,
                "arguments": {
                    "source_id": str(UUID(str(action.arguments["source_id"])))
                },
            }
        except ValueError:
            raise HTTPException(422, "Invalid source_id") from None
    args = tools.arguments(action.tool, action.arguments)
    return {"tool": action.tool, "arguments": args.model_dump(mode="json")}


def action_digest(action):
    return sha(json.dumps(action, sort_keys=True, separators=(",", ":")))


@router.get("/runs")
def runs(request: Request):
    with transaction(request.state.audit_id) as db:
        scope(db, request)
        rows = db.execute(
            "select id,steps,state,next_step,receipts,created_at from integrations.runs order by created_at desc limit 40"
        ).fetchall()
        for row in rows:
            if row["state"] == "awaiting_approval":
                row["argument_digest"] = action_digest(row["steps"][row["next_step"]])
        return rows


@router.post("/runs")
def create_run(request: Request, body: Plan):
    steps = [normalize_action(step) for step in body.steps]
    with transaction(request.state.audit_id) as db:
        ctx = scope(db, request)
        usable = tools.allowed(ctx)
        if "organization.manage" in ctx["permissions"]:
            usable.append("sync_source")
            if "documents.upload" in ctx["permissions"]:
                usable.append("create_issue")
        if any(step["tool"] not in usable for step in steps):
            raise HTTPException(
                403, "Workflow contains a tool unavailable to this user"
            )
        args = (ctx["tenant_id"], ctx["workspace_id"], ctx["user_id"], body.request_id)
        row = db.execute(
            """insert into integrations.runs(tenant_id,workspace_id,owner_id,request_id,steps)
            values(%s,%s,%s,%s,%s) on conflict(tenant_id,workspace_id,owner_id,request_id) do nothing
            returning id,state,next_step""",
            (*args, Jsonb(steps)),
        ).fetchone()
        if row:
            record(db, "agent.run.created", row["id"])
            return row
        previous = require(
            db.execute(
                """select id,state,next_step,steps from integrations.runs
            where (tenant_id,workspace_id,owner_id,request_id)=(%s,%s,%s,%s)""",
                args,
            ).fetchone()
        )
        if previous.pop("steps") != steps:
            raise HTTPException(
                409, "Workflow key was already used with different arguments"
            )
        return previous


@router.post("/runs/{run_id}/approve")
def approve(request: Request, run_id: UUID, body: Approval):
    with transaction(request.state.audit_id) as db:
        ctx = scope(db, request, manage=True)
        run = require(
            db.execute(
                "select * from integrations.runs where id=%s for update", (run_id,)
            ).fetchone()
        )
        if run["state"] != "awaiting_approval" or run["next_step"] != body.step:
            raise HTTPException(
                409, "Approval no longer matches the pending workflow step"
            )
        action = run["steps"][body.step]
        if (
            action["tool"] not in APPROVAL_ACTIONS
            or action_digest(action) != body.argument_digest
        ):
            raise HTTPException(
                409, "Approval must match the exact pending tool arguments"
            )
        db.execute(
            """insert into integrations.approvals(tenant_id,workspace_id,owner_id,run_id,step,argument_digest)
            values(%s,%s,%s,%s,%s,%s) on conflict(run_id,step) do update set
            argument_digest=excluded.argument_digest,expires_at=now()+interval '10 minutes',consumed=false""",
            (
                ctx["tenant_id"],
                ctx["workspace_id"],
                ctx["user_id"],
                run_id,
                body.step,
                body.argument_digest,
            ),
        )
        db.execute("update integrations.runs set state='ready' where id=%s", (run_id,))
        record(db, "agent.step.approved", run_id)
        return {"state": "ready"}


class Resume(Payload):
    step: int = Field(ge=0, le=3)


@router.post("/runs/{run_id}/step")
def step(request: Request, run_id: UUID, body: Resume):
    with transaction(request.state.audit_id) as db:
        ctx = scope(db, request)
        run = require(
            db.execute(
                "select * from integrations.runs where id=%s for update", (run_id,)
            ).fetchone()
        )
        current = run["next_step"]
        if current > body.step:
            return {
                "state": run["state"],
                "next_step": current,
                "receipt": run["receipts"][body.step],
            }
        if run["state"] in ("cancelled", "completed") or current != body.step:
            raise HTTPException(409, "Workflow is closed or its checkpoint has changed")
        action = run["steps"][current]
        if action["tool"] in APPROVAL_ACTIONS:
            approval = db.execute(
                """update integrations.approvals set consumed=true where
                run_id=%s and step=%s and argument_digest=%s and not consumed and expires_at>now() returning step""",
                (run_id, current, action_digest(action)),
            ).fetchone()
            if not approval:
                db.execute(
                    "update integrations.runs set state='awaiting_approval' where id=%s",
                    (run_id,),
                )
                return {
                    "state": "awaiting_approval",
                    "action": action,
                    "argument_digest": action_digest(action),
                    "next_step": current,
                }
            if action["tool"] == "sync_source":
                result = sync_source(db, ctx, UUID(action["arguments"]["source_id"]))
                receipt = {"tool": action["tool"], "state": result["state"]}
            else:
                if (
                    "organization.manage" not in ctx["permissions"]
                    or "documents.upload" not in ctx["permissions"]
                ):
                    raise HTTPException(403, "Issue workflow permission was revoked")
                issue = issues.create(
                    db,
                    ctx,
                    issues.Issue(
                        request_key=uuid5(run_id, str(current)), **action["arguments"]
                    ),
                )
                result = {"state": "created", "issue_id": issue["id"]}
                receipt = {
                    "tool": "create_issue",
                    "state": "created",
                    "issue_id": str(issue["id"]),
                }
        else:
            result = tools.invoke(db, ctx, action["tool"], action["arguments"])
            receipt = {
                "tool": action["tool"],
                "state": "read",
                "count": len(result.get("items", result.get("nodes", []))),
            }
        state = "completed" if current + 1 == len(run["steps"]) else "ready"
        db.execute(
            "update integrations.runs set next_step=%s,state=%s,receipts=receipts||%s where id=%s",
            (current + 1, state, Jsonb([receipt]), run_id),
        )
        record(db, "agent.step.completed", run_id)
        return {
            "state": state,
            "next_step": current + 1,
            "receipt": receipt,
            "result": result,
        }


@router.post("/runs/{run_id}/cancel")
def cancel(request: Request, run_id: UUID):
    with transaction(request.state.audit_id) as db:
        scope(db, request)
        require(
            db.execute(
                """update integrations.runs set state='cancelled'
            where id=%s and state in ('ready','awaiting_approval','cancelled') returning id""",
                (run_id,),
            ).fetchone()
        )
        record(db, "agent.run.cancelled", run_id)
    return {"state": "cancelled"}
