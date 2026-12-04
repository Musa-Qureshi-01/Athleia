from contextlib import contextmanager
from types import SimpleNamespace

import httpx
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.policy.authority import classify
from shared.auth.foundation import provider, routes


def test_inline_password_and_email_verification(monkeypatch):
    monkeypatch.setenv("WORKOS_EVOLUTION_CLIENT_ID", "client_EvaluationFixture")
    monkeypatch.setenv("WORKOS_EVOLUTION_API_KEY", "fixture-key")
    requests = []
    sessions = []

    def upstream(url, *, timeout, json, headers=None):
        requests.append(json)
        if url.endswith("/users"):
            assert json["email_verified"] is False
            return httpx.Response(201, request=httpx.Request("POST", url))
        assert json["client_id"] == "client_EvaluationFixture"
        if json["grant_type"] == "password":
            return httpx.Response(
                400,
                json={
                    "code": "email_verification_required",
                    "pending_authentication_token": "verification-fixture",
                },
            )
        assert (
            json["grant_type"] == "urn:workos:oauth:grant-type:email-verification:code"
        )
        assert json["pending_authentication_token"] == "verification-fixture"
        return httpx.Response(
            200,
            request=httpx.Request("POST", url),
            json={
                "user": {
                    "id": "user-fixture",
                    "email": "alice@example.com",
                    "email_verified": True,
                },
                "access_token": "fixture-access-token",
            },
        )

    @contextmanager
    def transaction(_):
        yield SimpleNamespace(execute=lambda sql, params: sessions.append(params))

    monkeypatch.setattr(provider.httpx, "post", upstream)
    monkeypatch.setattr(routes, "transaction", transaction)
    monkeypatch.setattr(
        provider,
        "verify",
        lambda token, realm: provider.Session(
            realm,
            "https://issuer.example.com",
            "user-fixture",
            "sid-fixture",
            2000000000,
        ),
    )
    app = FastAPI()
    app.include_router(routes.router)

    @app.middleware("http")
    async def fixture_request(request, call_next):
        request.state.audit_id = "fixture"
        return await call_next(request)

    client = TestClient(app)
    root = "/api/v1/auth/evaluation/"
    for action in ("password", "verify-email"):
        assert classify("POST", root + action).realm == "public"
    start = client.post(
        root + "password",
        json={
            "email": "alice@example.com",
            "password": "fixture-password",
            "create_account": True,
        },
    )
    assert start.json() == {
        "step": "verify_email",
        "pending_token": "verification-fixture",
    }
    assert start.headers["Cache-Control"] == "no-store"
    assert not sessions and "Set-Cookie" not in start.headers
    verified = client.post(
        root + "verify-email",
        json={"code": "123456", "pending_token": "verification-fixture"},
    )
    assert verified.json() == {"realm": "evaluation"}
    assert "HttpOnly" in verified.headers["Set-Cookie"]
    assert sessions[0][0] == "evaluation"
    assert "fixture-access-token" not in verified.text
    invalid = client.post(
        root + "password", json={"email": "invalid", "password": "do-not-echo"}
    )
    assert invalid.status_code == 422
    assert "do-not-echo" not in invalid.text
    assert len(requests) == 3
