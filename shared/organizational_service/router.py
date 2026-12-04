"""Product organizations. WorkOS supplies verified principals to the gateway."""
from hashlib import sha256
from secrets import token_urlsafe
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Request
from pydantic import BaseModel, Field
from psycopg.types.json import Jsonb

from shared.auth.foundation.store import scoped, transaction

router = APIRouter(tags=["Organizations"])
Role = Literal["admin", "member", "viewer"]


class Organization(BaseModel):
    name: str = Field(min_length=1, max_length=160)


class Invitation(BaseModel):
    email: str = Field(max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    role: Role


@router.post("/organizations/invitations", status_code=201)
def invite(data: Invitation, request: Request):
    secret = token_urlsafe(32)
    with transaction(request.state.audit_id) as db:
        scoped(db, request)
        row = db.execute(
            "select organizations.invite(%s,%s,%s) as id",
            (data.email, data.role, sha256(secret.encode()).hexdigest()),
        ).fetchone()
    return {**row, "invitation_token": secret}


class Acceptance(BaseModel):
    token: str = Field(min_length=32, max_length=128)


@router.post("/organizations/invitations/accept")
def accept(data: Acceptance, request: Request):
    with transaction(request.state.audit_id) as db:
        scoped(db, request, False)
        return db.execute(
            "select organizations.accept_invitation(%s) as tenant_id",
            (sha256(data.token.encode()).hexdigest(),),
        ).fetchone()


@router.get("/organizations/members")
def members(request: Request):
    with transaction(request.state.audit_id) as db:
        scoped(db, request)
        return db.execute(
            "select principal_id,role,active from organizations.memberships order by created_at"
        ).fetchall()


class Member(BaseModel):
    role: Role
    active: bool


@router.patch("/organizations/members/{principal_id}")
def member(principal_id: UUID, data: Member, request: Request):
    with transaction(request.state.audit_id) as db:
        scoped(db, request)
        db.execute(
            "select organizations.change_member(%s,%s,%s)",
            (principal_id, data.role, data.active),
        )
    return {"updated": True}


class Settings(Organization):
    preferences: dict
    active: bool
    query_limit: int = Field(ge=0, le=10000000)
    search_enabled: bool


@router.get("/organizations/settings")
def configuration(request: Request):
    with transaction(request.state.audit_id) as db:
        scoped(db, request)
        return db.execute("select * from organizations.configuration()").fetchone()


@router.put("/organizations/settings")
def org_settings(data: Settings, request: Request):
    with transaction(request.state.audit_id) as db:
        scoped(db, request)
        db.execute(
            "select organizations.configure(%s,%s,%s,%s,%s)",
            (
                data.name,
                Jsonb(data.preferences),
                data.active,
                data.query_limit,
                data.search_enabled,
            ),
        )
    return {"updated": True}


@router.get("/organizations/audit")
def audit(request: Request):
    with transaction(request.state.audit_id) as db:
        scoped(db, request)
        return db.execute(
            "select * from governance.audit_events order by created_at desc limit 100"
        ).fetchall()
