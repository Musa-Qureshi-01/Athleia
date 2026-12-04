from datetime import datetime, timedelta, timezone
import base64
import json
from pathlib import Path
from types import SimpleNamespace
from uuid import uuid4

from cryptography.fernet import Fernet
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
import psycopg
import pytest

from app.policy import authority
from shared.auth.foundation.store import transaction
from shared.integrations import connectors, providers, routes


@pytest.fixture(scope="session")
def integration_cluster(knowledge_db):
    with psycopg.connect(knowledge_db[0], autocommit=True) as db:
        db.execute(
            Path("database/migrations/011_01_integrations.sql").read_text(
                encoding="utf8"
            )
        )
    return knowledge_db


@pytest.fixture
def connector_queue_cleanup(integration_cluster):
    queued = []
    yield queued
    with psycopg.connect(integration_cluster[0]) as db:
        db.execute("delete from knowledge.jobs where version_id=any(%s)", (queued,))


def request(accounts, profile, **headers):
    return SimpleNamespace(
        state=SimpleNamespace(session=accounts[profile][0], audit_id=uuid4()),
        headers=headers,
    )


def test_tool_delegation_and_workflow(integration_cluster, accounts, monkeypatch):
    monkeypatch.setattr(authority.limits, "enforce", lambda *_: None)
    owner = request(accounts, "owner")
    other = request(accounts, "other")
    app = FastAPI()
    app.add_middleware(authority.Authority)
    app.include_router(routes.router)
    app.include_router(connectors.router)
    monkeypatch.setattr(
        authority.provider,
        "authenticate",
        lambda req: accounts[req.headers["test-profile"]][0],
    )
    with TestClient(app) as client:
        personal = client.post(
            "/api/v1/integrations/mcp/grants",
            headers={"test-profile": "personal"},
            json={"tools": ["documents"]},
        )
        assert personal.status_code == 403
        ticket = client.post(
            "/api/v1/integrations/mcp/grants",
            headers={"test-profile": "owner"},
            json={"tools": ["documents"]},
        )
        assert ticket.status_code == 201, ticket.text
        grant = ticket.json()
        raw = grant["token"]
        auth = {"Authorization": "Bearer " + raw}
        bridge = "/api/v1/integrations/mcp/dispatch"
        assert client.post(bridge, json={}).status_code == 401
        assert [
            item["name"]
            for item in client.post(bridge, headers=auth, json={}).json()["tools"]
        ] == ["documents"]
        assert (
            client.post(
                bridge,
                headers=auth,
                json={"tool": "search", "arguments": {"query": "test"}},
            ).status_code
            == 403
        )
        assert (
            client.post(
                bridge,
                headers=auth,
                json={"tool": "documents", "arguments": {"limit": 31}},
            ).status_code
            == 422
        )
        assert (
            client.post(
                bridge,
                headers=auth,
                json={"tool": "documents", "arguments": {"limit": 1}},
            ).status_code
            == 200
        )
        revoke_url = "/api/v1/integrations/mcp/grants/" + grant["id"]
        assert (
            client.delete(revoke_url, headers={"test-profile": "other"}).status_code
            == 404
        )
        assert (
            client.delete(revoke_url, headers={"test-profile": "owner"}).status_code
            == 204
        )
        assert client.post(bridge, headers=auth, json={}).status_code == 401
        fresh = routes.grant(owner, routes.Grant(tools=["documents"]))
        with psycopg.connect(integration_cluster[0]) as db:
            db.execute(
                "update integrations.mcp_grants set expires_at=now() where id=%s",
                (fresh["id"],),
            )
        assert (
            client.post(
                bridge, headers={"Authorization": "Bearer " + fresh["token"]}, json={}
            ).status_code
            == 401
        )

    plan = routes.Plan(request_id=uuid4(), steps=[routes.Action(tool="documents")])
    run = routes.create_run(owner, plan)
    assert routes.create_run(owner, plan)["id"] == run["id"]
    assert routes.runs(other) == []
    first = routes.step(owner, run["id"], routes.Resume(step=0))
    assert first["state"] == "completed"
    assert (
        routes.step(owner, run["id"], routes.Resume(step=0))["receipt"]
        == first["receipt"]
    )


def test_connector_sync_approval_and_acl(
    integration_cluster, accounts, monkeypatch, tmp_path, connector_queue_cleanup
):
    for key, value in {
        "AXIOS_CONNECT_ENCRYPTION_KEY": Fernet.generate_key().decode(),
        "AXIOS_CONNECT_GITHUB_CLIENT_ID": "fixture-id",
        "AXIOS_CONNECT_GITHUB_CLIENT_SECRET": "fixture-secret",
        "AXIOS_OBJECT_BACKEND": "local",
        "AXIOS_PRIVATE_OBJECT_ROOT": str(tmp_path),
    }.items():
        monkeypatch.setenv(key, value)
    owner = request(accounts, "owner")
    viewer = request(accounts, "viewer")
    events = []

    def token(provider, **grant):
        events.append(grant["grant_type"])
        return {
            "access_token": "access-value",
            "refresh_token": "refresh-value",
        }, datetime.now(timezone.utc) + timedelta(hours=1)

    monkeypatch.setattr(providers, "token", token)
    from urllib.parse import parse_qs, urlsplit

    started = connectors.oauth_start(
        owner, connectors.Connect(provider="github", target="org/repo/manual.txt")
    )
    state = parse_qs(urlsplit(started["authorization_url"]).query)["state"][0]
    reply = connectors.oauth_finish(
        owner, connectors.Callback(state=state, code="mock")
    )
    source_id = reply["source_id"]
    with pytest.raises(HTTPException) as replayed:
        connectors.oauth_finish(owner, connectors.Callback(state=state, code="mock"))
    assert replayed.value.status_code == 404
    with psycopg.connect(integration_cluster[0]) as db:
        stored = db.execute(
            "select ciphertext from integrations.credentials where source_id=%s",
            (source_id,),
        ).fetchone()[0]
        assert b"access-value" not in stored and b"refresh-value" not in stored
        db.execute(
            "update integrations.credentials set expires_at=now() where source_id=%s",
            (source_id,),
        )

    def file(provider, target, access, checkpoint):
        assert provider == "github" and access == "access-value"
        events.append("read")
        content = None if checkpoint == "rev-1" else b"Authorized fixture\n"
        return "rev-1", "manual.txt", content

    monkeypatch.setattr(providers, "source_file", file)
    plan = routes.Plan(
        request_id=uuid4(),
        steps=[routes.Action(tool="sync_source", arguments={"source_id": source_id})],
    )
    run = routes.create_run(owner, plan)
    waiting = routes.step(owner, run["id"], routes.Resume(step=0))
    assert waiting["state"] == "awaiting_approval"
    assert events == ["authorization_code"]
    with pytest.raises(HTTPException) as mismatch:
        routes.approve(
            owner, run["id"], routes.Approval(step=0, argument_digest="0" * 64)
        )
    assert mismatch.value.status_code == 409
    routes.approve(
        owner,
        run["id"],
        routes.Approval(step=0, argument_digest=waiting["argument_digest"]),
    )
    result = routes.step(owner, run["id"], routes.Resume(step=0))
    assert result["result"]["state"] == "queued"
    connector_queue_cleanup.append(result["result"]["version_id"])
    assert events == ["authorization_code", "refresh_token", "read"]
    assert routes.step(owner, run["id"], routes.Resume(step=0))["state"] == "completed"
    doc = result["result"]["document_id"]
    assert connectors.synchronize(owner, source_id)["state"] == "unchanged"
    with transaction() as db:
        routes.scope(db, owner)
        assert (
            db.execute(
                "select id from knowledge.documents where id=%s", (doc,)
            ).fetchone()["id"]
            == doc
        )
    with transaction() as db:
        routes.scope(db, viewer)
        assert not db.execute(
            "select id from knowledge.documents where id=%s", (doc,)
        ).fetchone()

    def revoked(*args):
        raise providers.UpstreamError(403)

    monkeypatch.setattr(providers, "source_file", revoked)
    assert connectors.synchronize(owner, source_id)["state"] == "disconnected"
    with transaction() as db:
        routes.scope(db, owner)
        assert not db.execute(
            "select id from knowledge.documents where id=%s", (doc,)
        ).fetchone()
    monkeypatch.setattr(providers, "revoke", lambda *_: None)
    assert connectors.disconnect(owner, source_id)["provider_revoked"]
    plan = routes.Plan(request_id=uuid4(), steps=[routes.Action(tool="documents")])
    run = routes.create_run(owner, plan)
    routes.cancel(owner, run["id"])
    with pytest.raises(HTTPException) as cancelled:
        routes.step(owner, run["id"], routes.Resume(step=0))
    assert cancelled.value.status_code == 409


def test_fixed_provider_targets_and_payload_validation():
    for candidate in (
        "https://internal.local/admin",
        "owner/repo/../../secret",
        "owner/repo/a%2Fb",
        "owner/repo/a\\b",
    ):
        with pytest.raises(HTTPException):
            providers.validate_target("github", candidate)
    assert providers.validate_target("github", "owner/repo/docs/Manual 1.md")
    with pytest.raises(HTTPException):
        providers.validate_target("google-drive", "https://attacker.example/path")
    with pytest.raises(providers.UpstreamError):
        providers.json_object(b'["malicious result"]')


def test_provider_adapters_track_revisions_and_ignore_download_urls(monkeypatch):
    calls = []
    target = "fixtureFileId"

    def upstream(method, url, *, params=None, **kwargs):
        calls.append((method, url))
        if url.startswith("https://api.github.com/"):
            return json.dumps(
                {
                    "type": "file",
                    "sha": "a" * 40,
                    "encoding": "base64",
                    "content": base64.b64encode(b"Grounded notes").decode(),
                    "download_url": "https://untrusted.example/file",
                }
            ).encode()
        assert url.startswith("https://www.googleapis.com/drive/v3/files/" + target)
        if url.endswith("/export"):
            return b"Google document contents"
        return json.dumps(
            {
                "id": target,
                "name": "Manual",
                "version": "17",
                "trashed": False,
                "mimeType": "application/vnd.google-apps.document",
                "capabilities": {"canDownload": True},
            }
        ).encode()

    monkeypatch.setattr(providers, "fetch", upstream)
    github = "acme/pumps/docs/manual.txt"
    assert providers.source_file("github", github, "fixture") == (
        "a" * 40,
        "manual.txt",
        b"Grounded notes",
    )
    assert providers.source_file("github", github, "fixture", "a" * 40)[2] is None
    assert providers.source_file("google-drive", target, "fixture") == (
        "17",
        "Manual.txt",
        b"Google document contents",
    )
    assert providers.source_file("google-drive", target, "fixture", "17")[2] is None
    assert len(calls) == 6
    assert all("untrusted.example" not in url for _, url in calls)


def test_metadata_entitlement_and_rls(integration_cluster):
    admin, runtime = integration_cluster[:2]
    with psycopg.connect(admin, autocommit=True) as db:
        db.execute(Path("database/migrations/014_01_data_intelligence.sql").read_text(encoding="utf8"))
        try:
            check_entitlement_and_rls(db, runtime)
        finally:
            db.execute(Path("database/rollback/014_01_data_intelligence.sql").read_text(encoding="utf8"))


def check_entitlement_and_rls(db, runtime):
    with db.transaction():
        assert db.execute(
            "select count(*) from access.application_entitlements where application='data-intelligence'"
        ).fetchone()[0] == 0
        tenant_id, workspace_id, user_id = db.execute(
            """select t.id,w.id,m.principal_id
               from tenancy.tenants t join tenancy.workspaces w on w.tenant_id=t.id
               join organizations.memberships m on m.organization_id=t.organization_id
               where m.role='owner' limit 1"""
        ).fetchone()
    db.execute("insert into access.application_entitlements values(%s,'data-intelligence')", (tenant_id,))
    with psycopg.connect(runtime) as connection:
        connection.execute(
            "select set_config('axios.principal',%s,true),set_config('axios.tenant',%s,true),set_config('axios.workspace',%s,true)",
            tuple(map(str, (user_id, tenant_id, workspace_id))),
        )
        assert connection.execute("select integrations.metadata_allowed(%s,%s)", (tenant_id, workspace_id)).fetchone()[0]
        connection.execute("insert into integrations.metadata_connections(tenant_id,workspace_id) values(%s,%s)", (tenant_id, workspace_id))
        assert connection.execute("select count(*) from integrations.metadata_connections").fetchone()[0] == 1
        connection.execute("select set_config('axios.tenant',%s,true)", (str(uuid4()),))
        assert connection.execute("select count(*) from integrations.metadata_connections").fetchone()[0] == 0
        connection.rollback()
