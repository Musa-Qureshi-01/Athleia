"""Shared validation and scoped transaction context for Integration and MCP."""

from hashlib import sha256

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict

from shared.auth.foundation.store import scoped


class Payload(BaseModel):
    model_config = ConfigDict(extra="forbid")


def sha(value):
    return sha256(value.encode()).hexdigest()


def scope(db, request, *, manage=False):
    ctx = scoped(db, request)
    if ctx["realm"] != "organizational" or (
        manage and "organization.manage" not in ctx["permissions"]
    ):
        raise HTTPException(403, "Organization permission required")
    set_workspace(db, ctx)
    return ctx


def set_workspace(db, ctx):
    db.execute("set local statement_timeout='5s'")
    db.execute("set local lock_timeout='2s'")
    db.execute(
        "select set_config('axios.workspace',%s,true)", (str(ctx["workspace_id"]),)
    )


def record(db, event, target):
    db.execute("select governance.record(%s,%s)", (event, str(target)))


def require(row):
    if not row:
        raise HTTPException(404, "Resource unavailable in this workspace")
    return row
