"""Only the external IdP is substituted. Tokens are signed, PostgreSQL and Redis are real."""
from datetime import datetime, timedelta, timezone
from hashlib import sha256
import os
from types import SimpleNamespace
from uuid import uuid4

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
import pytest

from app.policy.authority import Authority
from shared.auth.foundation import limits, provider
from shared.auth.foundation.routes import router
from shared.service_boundary import ServiceBoundary


def test_private_service_and_docs(monkeypatch):
    app = FastAPI()

    @app.get("/private")
    def private():
        return {"ok": True}

    app.add_middleware(ServiceBoundary, service="unit")
    client = TestClient(app)
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("AXIOS_DEV_DOCS", "1")
    key = "fixture-" + str(uuid4())
    monkeypatch.setenv("AXIOS_SERVICE_KEY_UNIT", key)
    assert (
        client.get("/private", headers={"X-Tenant-ID": str(uuid4())}).status_code == 403
    )
    assert client.get("/private", headers={"X-Axios-Service": key}).status_code == 200
    for path in ("/docs", "/redoc", "/openapi.json"):
        assert client.get(path).status_code == 404


def test_gateway_sessions_limits_and_recovery(cluster, monkeypatch):
    url = os.getenv("AXIOS_TEST_REDIS_URL")
    if not url:
        pytest.skip("Set AXIOS_TEST_REDIS_URL to a disposable Redis database")
    monkeypatch.setenv("AXIOS_REDIS_URL", url)
    first, later = str(uuid4()), str(uuid4())
    policies = {
        "auth": {"seconds": 60, "max_requests": 1},
        "public": {"seconds": 60, "max_requests": 2},
    }
    limits._enforce(policies, [("auth", first), ("public", later)])
    with pytest.raises(HTTPException) as denied:
        limits._enforce(policies, [("auth", first), ("public", later)])
    assert denied.value.status_code == 429
    later_key = "axios:v1:public:" + sha256(later.encode()).hexdigest()
    assert limits.backend().get(later_key) == b"1"
    assert 0 < limits.backend().ttl(later_key) <= 60
    monkeypatch.setenv("ENVIRONMENT", "production")
    for realm, cid in [
        ("ORGANIZATIONAL", "client_OrgFixture"),
        ("EVOLUTION", "client_EvalFixture"),
    ]:
        monkeypatch.setenv("WORKOS_" + realm + "_CLIENT_ID", cid)
        monkeypatch.setenv("WORKOS_" + realm + "_API_KEY", "fixture")
    private = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    issuer = "https://fixture.invalid"
    keys = SimpleNamespace(
        get_signing_key_from_jwt=lambda token: SimpleNamespace(key=private.public_key())
    )
    monkeypatch.setattr(provider, "trust", lambda client: (issuer, keys))
    tokens = {}
    for realm, cid in [
        ("organizational", "client_OrgFixture"),
        ("evaluation", "client_EvalFixture"),
    ]:
        tokens[realm] = jwt.encode(
            {
                "client_id": cid,
                "iss": issuer,
                "sub": "same-http-user",
                "sid": "http-" + realm,
                "exp": datetime.now(timezone.utc) + timedelta(minutes=30),
            },
            private,
            algorithm="RS256",
            headers={"kid": "fixture"},
        )

    class Exchange:
        status_code = 200

        def raise_for_status(self):
            pass

        def __init__(self, code):
            self.code = code

        def json(self):
            return {
                "access_token": tokens[self.code],
                "user": {
                    "id": "same-http-user",
                    "email": "shared@example.test",
                    "email_verified": True,
                },
            }

    monkeypatch.setattr(
        provider.httpx, "post", lambda url, timeout, json: Exchange(json["code"])
    )
    app = FastAPI()
    app.add_middleware(Authority)
    app.include_router(router)

    @app.post("/api/v1/retrieve/search")
    def search():
        return {"ok": True}

    monkeypatch.setenv("AXIOS_CONSOLE_ORIGINS", "https://testserver")
    client = TestClient(app, base_url="https://testserver", headers={"Origin": "https://testserver"})
    import psycopg

    org_callback = "/api/v1/auth/organizational/callback"
    org_payload = {"code": "organizational", "verifier": "a" * 43}
    denied = client.post(org_callback, json=org_payload)
    assert denied.status_code == 403 and "set-cookie" not in denied.headers
    invitation = "i" * 40
    # The first owner is provisioned by an operator and invites the authenticating user.
    with psycopg.connect(cluster[0]) as db:
        db.execute("select set_config('axios.request',%s,true)", (str(uuid4()),))
        db.execute(
            "select identity.bind_session('organizational',%s,'fixture-owner','owner@example.test','bootstrap',now()+interval '1 minute')",
            (issuer,),
        )
        tenant = db.execute("select organizations.provision('Gateway A',%s)", (uuid4(),)).fetchone()[0]
        db.execute("select set_config('axios.tenant',%s,true)", (str(tenant),))
        db.execute("select organizations.invite('shared@example.test','member',%s)", (sha256(invitation.encode()).hexdigest(),))
    headers = {}
    for realm in tokens:
        res = client.post(
            "/api/v1/auth/" + realm + "/callback",
            json={"code": realm, "verifier": "a" * 43, "invitation": invitation if realm == "organizational" else None},
        )
        assert res.status_code == 200, res.text
        assert "access_token" not in res.json()
        assert (
            "HttpOnly" in res.headers["set-cookie"]
            and "Secure" in res.headers["set-cookie"]
        )
        assert (
            client.get(
                "/api/v1/auth/context", headers={"X-Axios-Realm": realm}
            ).status_code
            == 200
        )
        headers[realm] = {
            "Authorization": "Bearer " + tokens[realm],
            "X-Axios-Realm": realm,
        }
    assert client.get(
        "/api/v1/auth/context", headers={"X-Axios-Realm": "organizational"}
    ).json()["organization_id"]
    assert client.get(
        "/api/v1/auth/context", headers={"X-Axios-Realm": "evaluation"}
    ).json()["account_id"]
    org = headers["organizational"]
    personal = headers["evaluation"]
    assert (
        client.post(
            "/api/v1/organizations",
            headers=org,
            json={"name": "Gateway A", "provisioning_key": str(uuid4())},
        ).status_code
        == 404
    )
    assert client.get("/api/v1/auth/context", headers=personal).json()["account_id"]
    assert (
        client.get(
            "/api/v1/auth/context",
            headers={**personal, "X-Axios-Realm": "organizational"},
        ).status_code
        == 401
    )
    assert (
        client.get(
            "/api/v1/auth/context", headers={**org, "X-Axios-Realm": "evaluation"}
        ).status_code
        == 401
    )
    assert (
        client.get("/api/v1/organizations/members", headers=personal).status_code == 403
    )
    assert client.get("/api/v1/account/preferences", headers=org).status_code == 403
    assert (
        client.put(
            "/api/v1/account/preferences", headers=personal, json={"locale": "en"}
        ).status_code
        == 200
    )
    assert client.get("/api/v1/account/preferences", headers=personal).json()[
        "preferences"
    ] == {"locale": "en"}
    assert client.get("/__gateway/openapi.json").status_code == 404
    assert client.get("/__gateway/routes", headers=org).status_code == 403
    assert client.put(
        "/api/v1/account/preferences",
        headers={"Origin": "https://untrusted.example", "X-Axios-Realm": "evaluation"},
        json={"locale": "en"},
    ).status_code == 403
    with TestClient(app, base_url="https://testserver", cookies=client.cookies) as no_origin:
        assert no_origin.put(
            "/api/v1/account/preferences", headers={"X-Axios-Realm": "evaluation"},
            json={"locale": "en"},
        ).status_code == 403
    q = {**personal, "Idempotency-Key": str(uuid4())}
    assert (
        client.post(
            "/api/v1/retrieve/search", headers=q, json={"query": "fixture"}
        ).status_code
        == 200
    )
    assert (
        client.post(
            "/api/v1/retrieve/search", headers=q, json={"query": "fixture"}
        ).status_code
        == 409
    )
    with psycopg.connect(cluster[0], autocommit=True) as db:
        db.execute("update governance.rate_limit_policies set max_requests=1 where category='public'")
        db.execute("insert into governance.rate_limit_policies values('authenticated_edge',5,60) on conflict do nothing")
    # A shared IP can exhaust its anonymous bucket without denying signed sessions.
    with TestClient(app, base_url="https://testserver", client=("198.51.100.25", 4000)) as shared_ip:
        for _ in range(2):
            unsigned = shared_ip.get("/api/v1/auth/context")
        assert unsigned.status_code == 429
        assert shared_ip.get("/api/v1/auth/context", headers=personal).status_code == 200
        assert shared_ip.get("/api/v1/auth/context", headers=org).status_code == 200
    assert client.post("/api/v1/auth/logout", headers=personal).status_code == 200
    assert client.get("/api/v1/auth/context", headers=personal).status_code == 401
    with psycopg.connect(cluster[0], autocommit=True) as db:
        db.execute(
            "update governance.rate_limit_policies set max_requests=1 where category='auth'"
        )
    assert (
        client.post(
            "/api/v1/auth/evaluation/callback",
            json={"code": "evaluation", "verifier": "a" * 43},
        ).status_code
        == 429
    )
    monkeypatch.delenv("AXIOS_REDIS_URL")
    limits.backend.cache_clear()
    assert client.post("/api/v1/retrieve/search", headers=q, json={}).status_code == 503
    from shared.auth.foundation.store import pool

    pool().close()
    pool.cache_clear()
    monkeypatch.delenv("AXIOS_RUNTIME_DSN")
    assert client.get("/api/v1/auth/context", headers=org).status_code == 503


def test_production_entrypoint(monkeypatch):
    from app.main import app as gateway

    monkeypatch.setenv("ENVIRONMENT", "production")
    client = TestClient(gateway)
    assert client.get("/").json()["status"] == "healthy"
    for path in (
        "/__gateway/openapi.json",
        "/__gateway/docs",
        "/api/v1/auth/evolution/token",
        "/api/v1/users",
    ):
        assert client.get(path).status_code == 404
    assert client.post("/api/v1/auth/evolution/token", json={}).status_code == 404
    assert client.get("/__gateway/routes").status_code == 403
    assert client.get("/livez").json() == {"status": "alive"}
    assert client.get("/__gateway/prometheus").status_code == 403


def test_declared_and_streamed_body_limit(monkeypatch):
    from app.middleware.body_limit import BodyLimit
    from fastapi import Request

    monkeypatch.setattr("app.middleware.body_limit.body_limit", lambda _: 16)
    app = FastAPI()
    app.add_middleware(BodyLimit)

    @app.post("/api/v1/forms/evaluation")
    async def receive(request: Request):
        return {"size": len(await request.body())}

    with TestClient(app) as client:
        assert client.post("/api/v1/forms/evaluation", content=b"test").json() == {"size": 4}
        assert client.post("/api/v1/forms/evaluation", content=b"x" * 17).status_code == 413
        assert client.post("/api/v1/forms/evaluation", content=iter([b"x" * 9, b"x" * 9])).status_code == 413
