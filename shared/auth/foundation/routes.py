"""Organizational and personal account contracts, mounted at the gateway."""
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, HTTPException, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.routing import APIRoute
from pydantic import BaseModel, EmailStr, Field, SecretStr
from psycopg.types.json import Jsonb

from . import enterprise, personal, provider
from .evaluation_intake import router as evaluation_intake_router
from .store import context, scoped, transaction
from shared.auth.device_policy import enforce_desktop_access
from shared.organizational_service.router import router as organizations_router

router = APIRouter(prefix="/api/v1")
Realm = Literal["organizational", "evaluation"]
router.include_router(organizations_router)
router.include_router(evaluation_intake_router)


class InvitationPayload(BaseModel):
    invitation: str | None = Field(default=None, min_length=32, max_length=128)


class Callback(InvitationPayload):
    code: str = Field(min_length=1, max_length=4096)
    verifier: str = Field(pattern=r"^[A-Za-z0-9._~-]{43,128}$")


@router.get("/auth/{realm}/authorize")
def authorize(
    realm: Realm,
    request: Request,
    state: str = Query(pattern=r"^[a-zA-Z0-9_-]{32,128}$"),
    challenge: str = Query(pattern=r"^[a-zA-Z0-9_-]{43}$"),
    screen_hint: Literal["sign-in", "sign-up"] = "sign-in",
    provider_name: Literal[
        "authkit", "GoogleOAuth", "MicrosoftOAuth", "GitHubOAuth", "AppleOAuth"
    ] = Query("authkit", alias="provider"),
):
    enforce_desktop_access(request)
    if realm == enterprise.REALM and (
        screen_hint == "sign-up" or provider_name != "GoogleOAuth"
    ):
        raise HTTPException(403, "Use your invited work email or Google to sign in.")
    return {
        "authorization_url": provider.authorization_url(
            realm, state, challenge, provider_name, screen_hint
        )
    }


class CredentialRoute(APIRoute):
    def get_route_handler(self):
        handler = super().get_route_handler()

        async def handle(request):
            try:
                return await handler(request)
            except RequestValidationError:
                raise HTTPException(
                    422, "Enter a valid email and password or verification code."
                ) from None

        return handle


credential_router = APIRouter(route_class=CredentialRoute)


class PasswordLogin(InvitationPayload):
    email: EmailStr
    password: SecretStr = Field(min_length=1, max_length=1024)
    create_account: bool = False


class EmailVerification(InvitationPayload):
    code: str = Field(pattern=r"^[0-9]{6}$")
    pending_token: SecretStr = Field(min_length=1, max_length=4096)


@credential_router.post("/auth/{realm}/password")
def password_login(
    realm: Realm, payload: PasswordLogin, request: Request, response: Response
):
    enforce_desktop_access(request)
    service = enterprise if realm == enterprise.REALM else personal
    result = service.sign_in(
        payload.email,
        payload.password.get_secret_value(),
        payload.create_account,
        user_agent=request.headers.get("user-agent"),
        ip_address=request.client.host if request.client else None,
    )
    response.headers["Cache-Control"] = "no-store"
    return (
        result
        if isinstance(result, dict)
        else bind_login(realm, result, request, response, payload.invitation)
    )


@credential_router.post("/auth/{realm}/verify-email")
def verify_email(
    realm: Realm, payload: EmailVerification, request: Request, response: Response
):
    enforce_desktop_access(request)
    result = provider.authenticate_grant(
        realm,
        "urn:workos:oauth:grant-type:email-verification:code",
        code=payload.code,
        pending_authentication_token=payload.pending_token.get_secret_value(),
        user_agent=request.headers.get("user-agent"),
        ip_address=request.client.host if request.client else None,
    )
    response.headers["Cache-Control"] = "no-store"
    return (
        result
        if isinstance(result, dict)
        else bind_login(realm, result, request, response, payload.invitation)
    )


router.include_router(credential_router)


@router.post("/auth/{realm}/callback")
def callback(realm: Realm, payload: Callback, request: Request, response: Response):
    enforce_desktop_access(request)
    return bind_login(
        realm,
        provider.exchange(realm, payload.code, payload.verifier),
        request,
        response,
        payload.invitation,
    )


def bind_login(realm, result, request, response, invitation=None):
    session, email, token = result
    with transaction(request.state.audit_id) as db:
        db.execute(
            "select identity.bind_session(%s,%s,%s,%s,%s,%s)",
            (
                realm,
                session.issuer,
                session.subject,
                email,
                session.sid,
                datetime.fromtimestamp(session.expires, timezone.utc),
            ),
        )
        if realm == enterprise.REALM:
            enterprise.require_membership(db, invitation)
    cookie = provider.cookie_name(realm)
    response.set_cookie(
        cookie,
        token,
        httponly=True,
        secure=cookie.startswith("__Host-"),
        samesite="lax",
        path="/",
        expires=datetime.fromtimestamp(session.expires, timezone.utc),
    )
    return {"realm": realm}


@router.get("/auth/context")
def profile(request: Request):
    enforce_desktop_access(request)
    with transaction(request.state.audit_id) as db:
        result = scoped(db, request, False)
        if result["realm"] == enterprise.REALM and not result["tenant_id"]:
            raise HTTPException(403, "An active organization membership is required.")
        return result


@router.post("/auth/logout")
def logout(request: Request, response: Response):
    with transaction(request.state.audit_id) as db:
        context(db, request.state.session, require_tenant=False)
        db.execute("select identity.logout(%s)", (request.state.session.sid,))
    cookie = provider.cookie_name(request.state.session.realm)
    response.delete_cookie(
        cookie,
        path="/",
        secure=cookie.startswith("__Host-"),
        httponly=True,
        samesite="lax",
    )
    return {"revoked": True}


@router.get("/account/preferences")
def preferences(request: Request):
    with transaction(request.state.audit_id) as db:
        scoped(db, request)
        return db.execute(
            "select preferences from consumer.account_preferences"
        ).fetchone()


@router.put("/account/preferences")
def save_preferences(data: dict, request: Request):
    with transaction(request.state.audit_id) as db:
        ctx = scoped(db, request)
        db.execute(
            "update consumer.account_preferences set preferences=%s where account_id=%s",
            (Jsonb(data), ctx["account_id"]),
        )
        db.execute(
            "select governance.record('account.preferences',%s)",
            (str(ctx["account_id"]),),
        )
    return {"updated": True}
