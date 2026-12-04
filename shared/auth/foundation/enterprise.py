"""Invitation-only WorkOS sign-in for role-governed organization workspaces."""

from hashlib import sha256

from fastapi import HTTPException

from . import provider

REALM = "organizational"


def sign_in(email, password, create_account, **client):
    if create_account:
        raise HTTPException(403, "Organization accounts are invitation only")
    return provider.authenticate_grant(
        REALM, "password", email=email, password=password, **client
    )


def require_membership(db, invitation):
    if invitation:
        db.execute(
            "select organizations.accept_invitation(%s)",
            (sha256(invitation.encode()).hexdigest(),),
        )
    if not db.execute(
        "select 1 from tenancy.available() where organization_id is not null limit 1"
    ).fetchone():
        raise HTTPException(
            403, "Use your organization invitation to sign in, or request a demo."
        )
