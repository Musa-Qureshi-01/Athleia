"""The caller selects a realm. Only verified claims bound to that application identify a session."""
import os
import re
from dataclasses import dataclass
from functools import lru_cache
from urllib.parse import urlencode

import httpx
import jwt
from fastapi import HTTPException


@dataclass(frozen=True)
class Session:
    realm: str
    issuer: str
    subject: str
    sid: str
    expires: int


def configuration(realm):
    prefixes = {
        "evaluation": "WORKOS_EVOLUTION_",
        "organizational": "WORKOS_ORGANIZATIONAL_",
    }
    if realm not in prefixes:
        raise HTTPException(401, "Unknown authentication realm")
    prefix = prefixes[realm]
    client = os.getenv(prefix + "CLIENT_ID", "")
    other = prefixes["organizational" if realm == "evaluation" else "evaluation"]
    if not re.fullmatch(r"client_[A-Za-z0-9]+", client) or client == os.getenv(
        other + "CLIENT_ID"
    ):
        raise HTTPException(503, "Distinct WorkOS applications must be configured")
    return prefix, client


@lru_cache(maxsize=4)
def trust(client):
    try:
        response = httpx.get(
            f"https://api.workos.com/user_management/{client}/.well-known/openid-configuration",
            timeout=5,
        )
        response.raise_for_status()
        metadata = response.json()
        if not metadata["jwks_uri"].startswith("https://") or not metadata[
            "issuer"
        ].startswith("https://"):
            raise ValueError()
        return metadata["issuer"], jwt.PyJWKClient(metadata["jwks_uri"], timeout=5)
    except (httpx.HTTPError, KeyError, ValueError):
        raise HTTPException(503, "WorkOS discovery unavailable") from None


def verify(token, realm):
    prefix, client = configuration(realm)
    default_issuer, keys = trust(client)
    issuer = os.getenv(prefix + "ISSUER") or default_issuer
    try:
        key = keys.get_signing_key_from_jwt(token)
        claims = jwt.decode(
            token,
            key.key,
            algorithms=["RS256"],
            issuer=issuer,
            options={
                "require": ["iss", "sub", "sid", "exp", "client_id"],
                "verify_aud": False,
            },
        )
        audience = claims.get("aud")
        expected = os.getenv(prefix + "AUDIENCE") or client
        if (
            audience is not None or os.getenv(prefix + "AUDIENCE")
        ) and expected not in (audience if isinstance(audience, list) else [audience]):
            raise jwt.InvalidAudienceError()
        if claims["client_id"] != client or not all(
            isinstance(claims[k], str) and claims[k] for k in ("sub", "sid")
        ):
            raise jwt.InvalidTokenError()
        return Session(realm, issuer, claims["sub"], claims["sid"], int(claims["exp"]))
    except jwt.PyJWKClientConnectionError:
        raise HTTPException(503, "Signing keys unavailable") from None
    except (jwt.PyJWTError, TypeError, ValueError):
        raise HTTPException(401, "Invalid WorkOS session") from None


def cookie_name(realm=None):
    return (
        "__Host-axios_session"
        if os.getenv("ENVIRONMENT", "").lower() in {"staging", "production"}
        else "axios_session"
    ) + ("_" + realm if realm in {"organizational", "evaluation"} else "")


def authenticate(request):
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    realm = request.headers.get("x-axios-realm", "")
    if not scheme:
        token = request.cookies.get(cookie_name(realm)) or request.cookies.get(cookie_name(), "")
    elif scheme.lower() != "bearer":
        token = ""
    if not token or len(token) > 16384:
        raise HTTPException(401, "WorkOS session required")
    return verify(token, realm)


def authorization_url(
    realm, state, challenge, provider_name="authkit", screen_hint="sign-in"
):
    _, client = configuration(realm)
    return "https://api.workos.com/user_management/authorize?" + urlencode(
        {
            "client_id": client,
            "redirect_uri": redirect_uri(),
            "response_type": "code",
            "provider": provider_name,
            **({"screen_hint": screen_hint} if provider_name == "authkit" else {}),
            "state": state,
            "code_challenge": challenge,
            "code_challenge_method": "S256",
        }
    )


def redirect_uri():
    return os.getenv("WORKOS_REDIRECT_URI", "http://localhost:3000/auth/callback")


def credentials(realm):
    prefix, client = configuration(realm)
    secret = os.getenv(prefix + "API_KEY")
    if not secret:
        raise HTTPException(503, "WorkOS credentials unavailable")
    return client, secret


def create_password_account(realm, email, password):
    _, secret = credentials(realm)
    try:
        response = httpx.post(
            "https://api.workos.com/user_management/users",
            timeout=8,
            headers={"Authorization": "Bearer " + secret},
            json={"email": email, "password": password, "email_verified": False},
        )
        if response.status_code in (400, 409, 422):
            raise HTTPException(
                400,
                "Could not create the account. If you already have an account, sign in. Otherwise try a stronger password.",
            )
        response.raise_for_status()
    except httpx.HTTPError:
        raise HTTPException(503, "WorkOS account creation unavailable") from None


def exchange(realm, code, verifier):
    return authenticate_grant(
        realm, "authorization_code", code=code, code_verifier=verifier
    )


def authenticate_grant(realm, grant, *, user_agent=None, ip_address=None, **fields):
    client, secret = credentials(realm)
    try:
        response = httpx.post(
            "https://api.workos.com/user_management/authenticate",
            timeout=8,
            json={
                "client_id": client,
                "client_secret": secret,
                "grant_type": grant,
                **({"user_agent": user_agent} if user_agent else {}),
                **({"ip_address": ip_address} if ip_address else {}),
                **fields,
            },
        )
        if response.status_code in (400, 401, 403, 422):
            if grant == "authorization_code":
                raise HTTPException(401, "Authorization code rejected")
            detail = response.json()
            if detail.get("code") == "email_verification_required":
                pending = detail.get("pending_authentication_token")
                if isinstance(pending, str) and 0 < len(pending) <= 4096:
                    return {"step": "verify_email", "pending_token": pending}
            if detail.get("code") in {
                "sso_required",
                "organization_selection_required",
                "mfa_challenge",
                "mfa_enrollment",
            }:
                raise HTTPException(
                    403,
                    "Your account requires an additional WorkOS sign-in step. Contact your workspace administrator if you need help.",
                )
            if grant == "password":
                raise HTTPException(401, "Check your email and password and try again.")
            raise HTTPException(401, "Check your verification code and try again.")
        response.raise_for_status()
        data = response.json()
        session = verify(data["access_token"], realm)
        user = data["user"]
        if (
            user["id"] != session.subject
            or user.get("email_verified") is not True
            or not user.get("email")
        ):
            raise HTTPException(403, "Verified provider identity required")
        return session, user["email"], data["access_token"]
    except (httpx.HTTPError, KeyError, ValueError):
        raise HTTPException(503, "WorkOS authentication unavailable") from None
