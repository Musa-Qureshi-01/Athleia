"""Positive method/path inventory. Unclassified legacy routes are closed at ingress."""

from dataclasses import dataclass
from hashlib import sha256
import os
import time
import re
from uuid import UUID, uuid4

from fastapi import HTTPException
from starlette.concurrency import run_in_threadpool
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

from shared.auth.device_policy import enforce_desktop_access
from shared.auth.foundation import limits, provider
from shared.auth.foundation.store import context, transaction
from shared.auth.foundation.provider import cookie_name
from shared.service_boundary import development_docs, matches
from shared.telemetry import span


@dataclass(frozen=True)
class Policy:
    realm: str
    category: str
    permission: str = ""
    service: str = ""
    application: str = ""


PUBLIC = Policy("public", "auth")
SHARED = Policy("shared", "principal")
ORG = Policy("organizational", "admin")
PERSONAL = Policy("evaluation", "account", "account.manage")
POLICIES = {
    ("POST", "/api/v1/integrations/mcp/dispatch"): Policy("public", "public"),
    ("POST", "/api/v1/voice/answer"): Policy("shared","ai","query.run",application="assistant"),
    ("POST", "/api/v1/voice/transcribe"): Policy("shared","voice_audio","query.run",application="assistant"),
    ("POST", "/api/v1/voice/rtc/{id}/turn"): Policy("public", "public"),
    ("POST", "/api/v1/forms/evaluation"): Policy("public", "public"),
    ("GET", "/api/v1/auth/context"): SHARED,
    ("POST", "/api/v1/auth/logout"): SHARED,
    ("POST", "/api/v1/organizations/invitations/accept"): ORG,
    ("POST", "/api/v1/organizations/invitations"): Policy(
        "organizational", "admin", "members.manage"
    ),
    ("GET", "/api/v1/organizations/members"): Policy(
        "organizational", "principal", "members.read"
    ),
    ("PATCH", "/api/v1/organizations/members/{id}"): Policy(
        "organizational", "admin", "members.manage"
    ),
    ("GET", "/api/v1/organizations/audit"): Policy(
        "organizational", "principal", "audit.read"
    ),
    ("GET", "/api/v1/organizations/settings"): Policy(
        "organizational", "principal", "organization.manage"
    ),
    ("PUT", "/api/v1/organizations/settings"): Policy(
        "organizational", "admin", "organization.manage"
    ),
    ("GET", "/api/v1/account/preferences"): PERSONAL,
    ("PUT", "/api/v1/account/preferences"): PERSONAL,
    ("POST", "/api/v1/reason/reason"): Policy("shared","ai","query.run","retrieval"),
    ("POST", "/api/v1/retrieve/suggest"): Policy("shared","principal","query.run","retrieval"),
    ("POST", "/api/v1/retrieve/search"): Policy(
        "shared", "ai", "query.run", "retrieval"
    ),
}
for method, resource, permission in (
    ("GET", "connection", "workspace.read"),
    ("POST", "connection", "organization.manage"),
    ("DELETE", "connection", "organization.manage"),
    ("PUT", "credential", "workspace.read"),
    ("DELETE", "credential", "workspace.read"),
    ("POST", "read", "workspace.read"),
    ("POST", "ask", "query.run"),
    ("PUT", "asset-link", "organization.manage"),
    ("DELETE", "asset-link/{metadata_id}/{asset_id}", "organization.manage"),
):
    POLICIES[method, "/api/v1/data-intelligence/" + resource] = Policy(
        "organizational", "principal", permission, application="data-intelligence"
    )
for method, path, permission in (
    ("GET","voice/status","workspace.read"),
    ("GET","voice/rtc/status","query.run"),
    ("POST","voice/rtc","query.run"),
    ("DELETE","voice/rtc/{id}","workspace.read"),
    ("GET","voice/preferences","workspace.read"),
    ("PUT","voice/preferences","workspace.read"),
    ("GET","voice/sessions","workspace.read"),
    ("POST","voice/sessions","query.run"),
    ("GET","voice/sessions/{id}","workspace.read"),
    ("DELETE","voice/sessions/{id}","workspace.read"),
    ("GET","issues","workspace.read"),
    ("POST","issues","documents.upload"),
    ("GET","issues/assignees","workspace.read"),
    ("GET","issues/{id}","workspace.read"),
    ("PATCH","issues/{id}","documents.upload"),
    ("POST","issues/{id}/comments","documents.upload"),
    ("GET","notifications","workspace.read"),
    ("PATCH","notifications/{id}/read","workspace.read"),
    ("POST","notifications/read-all","workspace.read"),
    ("GET","notifications/preferences","workspace.read"),
    ("PUT","notifications/preferences","workspace.read"),
):
    POLICIES[method,"/api/v1/"+path]=Policy(
        "shared","principal",permission,application="assistant" if path.startswith("voice/") else ""
    )
for method, path, permission in (
    ("GET", "mcp", "workspace.read"),
    ("POST", "mcp/grants", "workspace.read"),
    ("DELETE", "mcp/grants/{id}", "workspace.read"),
    ("GET", "connections", "workspace.read"),
    ("POST", "oauth/start", "organization.manage"),
    ("POST", "oauth/finish", "organization.manage"),
    ("POST", "connections/{id}/sync", "organization.manage"),
    ("DELETE", "connections/{id}", "organization.manage"),
    ("GET", "runs", "workspace.read"),
    ("POST", "runs", "workspace.read"),
    ("POST", "runs/{id}/step", "workspace.read"),
    ("POST", "runs/{id}/approve", "organization.manage"),
    ("POST", "runs/{id}/cancel", "workspace.read"),
):
    POLICIES[method, "/api/v1/integrations/" + path] = Policy(
        "organizational", "principal", permission
    )
POLICIES.update(
    {
        ("POST", "/api/v1/ingest/documents/upload"): Policy(
            "shared", "ingestion", "documents.upload", "ingestion"
        ),
        ("GET", "/api/v1/ingest/documents"): Policy(
            "shared", "principal", "workspace.read", "ingestion"
        ),
        ("GET", "/api/v1/assistant/models"): Policy(
            "shared", "principal", "workspace.read", "assistant"
        ),
        ("GET", "/api/v1/assistant/conversations"): Policy(
            "shared", "principal", "workspace.read", "assistant"
        ),
        ("GET", "/api/v1/assistant/conversations/{id}"): Policy(
            "shared", "principal", "workspace.read", "assistant"
        ),
        ("POST", "/api/v1/assistant/chat"): Policy(
            "shared", "ai", "query.run", "assistant"
        ),
    }
)
for realm in ("organizational", "evaluation"):
    POLICIES["GET", f"/api/v1/auth/{realm}/authorize"] = PUBLIC
    for action in ("callback", "password", "verify-email"):
        POLICIES["POST", f"/api/v1/auth/{realm}/{action}"] = PUBLIC
for form in ("demo", "career", "contact"):
    POLICIES["POST", "/api/v1/forms/" + form] = Policy(
        "public", "public", service="auth"
    )

for method, path, operation in (
    ("GET", "maintenance/assets", "read"),
    ("GET", "maintenance/assets/{id}", "read"),
    ("POST", "maintenance/assets/{id}/events", "write"),
    ("GET", "maintenance/assessments", "read"),
    ("POST", "maintenance/assessments", "write"),
    ("GET", "telemetry/channels", "read"),
    ("POST", "telemetry/channels", "write"),
    ("GET", "telemetry/channels/{id}/observations", "read"),
    ("POST", "telemetry/channels/{id}/observations", "write"),
    ("GET", "compliance/requirements", "read"),
    ("POST", "compliance/requirements", "review"),
    ("GET", "compliance/assessments", "read"),
    ("POST", "compliance/assessments", "write"),
    ("GET", "compliance/assessments/{id}/report", "read"),
    ("POST", "compliance/assessments/{id}/reviews", "review"),
):
    POLICIES[method, "/api/v1/" + path] = Policy(
        "organizational", "principal", "operations." + operation, application=path.split("/")[0]
    )


for method, path in (
    ("POST", "uploads"),
    ("PUT", "uploads/{id}/content"),
    ("GET", "documents/{id}"),
    ("PATCH", "documents/{id}"),
    ("GET", "versions/{id}/download"),
    ("GET", "versions/{id}/preview"),
    ("GET", "versions/{id}/structure"),
    ("GET", "versions/{id}/figure/{index}"),
    ("POST", "versions/{id}/reprocess"),
    ("GET", "collections"),
    ("POST", "collections"),
    ("PATCH", "collections/{id}"),
    ("PUT", "access"),
    ("GET", "documents/{id}/access"),
    ("GET", "collections/{id}/access"),
    ("GET", "jobs/{id}"),
    ("POST", "jobs/{id}/retry"),
    ("POST", "jobs/{id}/cancel"),
    ("GET", "entities/{id}/neighbors"),
    ("GET", "graph"),
    ("PUT", "graph/review"),
    ("GET", "versions/{id}/identifiers"),
    ("PUT", "entities/{id}/asset"),
):
    write = method != "GET"
    POLICIES[method, "/api/v1/ingest/" + path] = Policy(
        "shared",
        "ingestion" if write else "principal",
        "documents.upload" if write else "workspace.read",
        "ingestion",
    )

POLICIES["PATCH", "/api/v1/assistant/conversations/{id}"] = Policy(
    "shared", "principal", "workspace.read", "assistant"
)


def body_limit(policy):
    return {"ingestion": 51, "voice_audio": 3}.get(policy.category, 1) * 1024 * 1024


def console_origins():
    return {value.strip() for value in os.getenv(
        "AXIOS_CONSOLE_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"
    ).split(",") if value.strip() and "*" not in value}


def classify(method, path):
    path = re.sub(r"(/figure/)\d{1,5}$",r"\1{index}",path)
    path = re.sub(
        r"(?<=/)[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}(?=/|$)",
        "{id}",
        path,
    )
    if re.fullmatch(r"/api/v1/assistant/conversations/conv_[0-9a-f]{12}", path):
        path = "/api/v1/assistant/conversations/{id}"
    if re.fullmatch(r"/api/v1/organizations/members/[0-9a-fA-F-]{36}", path):
        path = "/api/v1/organizations/members/{id}"
    return POLICIES.get((method, path))


def _requires_desktop_access(policy: Policy, path: str) -> bool:
    if path == "/api/v1/auth/logout":
        return False
    if path == "/api/v1/forms/evaluation" or path.startswith("/api/v1/auth/"):
        return True
    return policy.realm != "public"


def check_ingress(request, policy):
    category = "auth" if policy.category == "auth" else "public"
    ip = request.client.host if request.client else "unknown"
    if policy.realm != "public" and (
        request.headers.get("authorization")
        or any(cookie_name(realm) in request.cookies for realm in (None, "organizational", "evaluation"))
    ):
        limits.enforce_credential_ingress(request.state.audit_id, ip)
        return
    with transaction(request.state.audit_id) as db:
        limits.enforce(db, [(category, ip)])


def authorize(request, policy, fingerprint):
    if policy.realm == "public":
        return
    session = request.state.session
    with transaction(request.state.audit_id) as db:
        selection = (
            None
            if request.url.path.endswith("/auth/logout")
            else request.headers.get("x-workspace-selection")
        )
        ctx = context(
            db,
            session,
            selection,
            require_tenant=bool(policy.permission),
            workspace_id=request.headers.get("x-axios-workspace"),
        )
        scopes = [("principal", ctx["user_id"])]
        if ctx.get("account_id"):
            scopes += [("account", ctx["account_id"]), ("personal", ctx["tenant_id"])]
        elif ctx.get("organization_id"):
            scopes.append(("organization", ctx["organization_id"]))
        if policy.category in ("admin", "ai", "ingestion"):
            scopes.append((policy.category, ctx.get("tenant_id") or ctx["user_id"]))
        limits.enforce(db, scopes)
        denied = policy.realm not in ("shared", session.realm) or (
            policy.permission and policy.permission not in ctx["permissions"]
        )
        application = policy.application or {
            "ingestion": "documents",
            "retrieval": "search",
            "assistant": "assistant",
        }.get(policy.service)
        denied = denied or (application and application not in ctx["applications"])
        if denied:
            db.execute(
                "select governance.record(%s,%s,'denied')",
                (request.method, request.url.path),
            )
        elif policy.category == "ai":
            try:
                key = UUID(request.headers.get("idempotency-key", ""))
            except ValueError:
                raise HTTPException(400, "Idempotency-Key UUID required") from None
            first = db.execute(
                "select governance.reserve(%s,%s,%s,%s) as first",
                (ctx["workspace_id"], key, request.url.path, fingerprint),
            ).fetchone()["first"]
            if not first:
                raise HTTPException(409, "Request already admitted")
        request.state.principal = ctx["user_id"]
        request.state.session = session
        request.state.tenant = ctx.get("tenant_id")
    if denied:
        raise HTTPException(403, "Operation denied")


def audit_denial(request):
    with transaction(request.state.audit_id) as db:
        context(
            db,
            request.state.session,
            request.headers.get("x-workspace-selection"),
            require_tenant=False,
        )
        db.execute(
            "select governance.record(%s,%s,'denied')",
            (request.method, request.url.path),
        )


class Authority(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        path = request.url.path
        if path == "/" and request.method == "GET":
            return JSONResponse({"service": "Axios gateway", "status": "healthy"})
        if request.method == "GET" and path in {"/livez", "/readyz"}:
            return await call_next(request)
        if path in {
            "/__gateway/docs",
            "/__gateway/redoc",
            "/__gateway/openapi.json",
            "/docs/oauth2-redirect",
        }:
            if development_docs():
                return await call_next(request)
            return JSONResponse({"detail": "Unavailable"}, status_code=404)
        if path.startswith("/__gateway/"):
            if not matches(
                os.getenv("AXIOS_OPERATOR_KEY", ""),
                request.headers.get("x-axios-operator", ""),
            ):
                return JSONResponse(
                    {"detail": "Operator credential required"}, status_code=403
                )
            if (
                path
                in {
                    "/__gateway/health",
                    "/__gateway/routes",
                    "/__gateway/metrics",
                    "/__gateway/prometheus",
                    "/__gateway/knowledge/ready",
                    "/__gateway/circuit-breakers",
                }
                and request.method == "GET"
            ):
                return await call_next(request)
        policy = classify(request.method, path)
        if not policy:
            return JSONResponse({"detail": "Route unavailable"}, status_code=404)
        origin = request.headers.get("origin")
        origins = console_origins()
        if origin and origin not in origins:
            return JSONResponse({"detail": "Origin denied"}, status_code=403)
        if (request.method in {"POST", "PUT", "PATCH", "DELETE"}
                and not request.headers.get("authorization")
                and any(cookie_name(realm) in request.cookies for realm in (None, "organizational", "evaluation"))
                and origin not in origins):
            return JSONResponse({"detail": "Origin required for cookie-authenticated writes"}, status_code=403)
        started = time.monotonic()

        def observe(code):
            metrics = getattr(request.app.state, "metrics", None)
            if metrics and policy.service in {"ingestion", "retrieval", "assistant"}:
                operation = (
                    "upload"
                    if policy.category == "ingestion" and "upload" in path
                    else policy.service
                )
                metrics.record_knowledge(
                    operation, code, int((time.monotonic() - started) * 1000)
                )

        request.state.audit_id = uuid4()
        request.state.upstream = policy.service
        try:
            if _requires_desktop_access(policy, path):
                enforce_desktop_access(request)
            with span("gateway.ingress_admission"):
                await run_in_threadpool(check_ingress, request, policy)
            if policy.realm != "public":
                with span("gateway.session_verification"):
                    request.state.session = await run_in_threadpool(
                        provider.authenticate, request
                    )
            length = request.headers.get("content-length")
            maximum = body_limit(policy)
            if length and (
                not length.isdecimal() or len(length) > 10 or int(length) > maximum
            ):
                raise HTTPException(413, "Request exceeds size limit")
            fingerprint = (
                sha256(await request.body()).hexdigest()
                if policy.category == "ai"
                else ""
            )
            with span("gateway.workspace_authorization"):
                await run_in_threadpool(authorize, request, policy, fingerprint)
            response = await call_next(request)
            if response.status_code in (403, 409) and policy.category == "admin":
                await run_in_threadpool(audit_denial, request)
            observe(response.status_code)
            response.headers["Cache-Control"] = "no-store"
            response.headers["X-Request-ID"] = str(request.state.audit_id)
            return response
        except HTTPException as exc:
            observe(exc.status_code)
            return JSONResponse(
                {"detail": exc.detail}, status_code=exc.status_code, headers=exc.headers
            )
