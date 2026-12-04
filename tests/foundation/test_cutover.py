from uuid import uuid4

import httpx
import psycopg
from psycopg.rows import dict_row
import pytest
from starlette.requests import Request

from database.reviewed_backfill import apply
from app.proxy.engine import ProxyEngine


def test_reviewed_legacy_backfill(cluster):
    dsn = cluster[0].rsplit("/", 1)[0] + "/existing"
    with psycopg.connect(dsn, row_factory=dict_row) as db:
        db.execute("select set_config('axios.request',%s,true)", (str(uuid4()),))
        db.execute(
            """select identity.bind_session('organizational','https://fixture.invalid','confirmed',
                   'matching@example.test','reviewed',now()+interval '5 minutes')"""
        )
        row = {
            "source_table": "organizational_users",
            "source_id": "old-id",
            "issuer": "https://fixture.invalid",
            "subject": "confirmed",
            "evidence_ref": "fixture-case-1",
        }
        apply(db, [row, row])
        assert (
            db.execute("select count(*) as n from identity.legacy_links").fetchone()[
                "n"
            ]
            == 1
        )
        assert (
            db.execute(
                "select count(*) as n from organizations.memberships"
            ).fetchone()["n"]
            == 0
        )
        with pytest.raises(ValueError):
            apply(
                db,
                [
                    {
                        **row,
                        "source_table": "evolution_accounts",
                        "source_id": "evo_preview",
                    }
                ],
            )
        assert (
            db.execute("select count(*) as n from consumer.accounts").fetchone()["n"]
            == 0
        )


@pytest.mark.asyncio
async def test_proxy_dispatches_verified_scope(monkeypatch):
    from uuid import UUID

    principal = uuid4()
    tenant = uuid4()
    secret = str(uuid4())
    monkeypatch.setenv("AXIOS_SERVICE_KEY_RETRIEVAL", secret)

    async def receive():
        return {"type": "http.request", "body": b"{}", "more_body": False}

    req = Request(
        {
            "type": "http",
            "scheme": "https",
            "path": "/api/v1/retrieve/search",
            "query_string": b"",
            "method": "POST",
            "headers": [
                (b"x-tenant-id", str(uuid4()).encode()),
                (b"authorization", b"private"),
            ],
            "server": ("gateway", 443),
            "client": ("127.0.0.1", 1),
        },
        receive,
    )
    req.state.upstream = "retrieval"
    req.state.tenant = tenant
    req.state.principal = principal

    def upstream(request):
        assert request.url.path == "/api/v1/search"
        assert UUID(request.headers["x-tenant-id"]) == tenant
        assert UUID(request.headers["x-principal-id"]) == principal
        assert (
            request.headers["x-axios-service"] == secret
            and "authorization" not in request.headers
        )
        return httpx.Response(200, json={"ok": True})

    engine = ProxyEngine()
    await engine.close()
    engine._client = httpx.AsyncClient(transport=httpx.MockTransport(upstream))
    try:
        assert (await engine.forward(req, "http://private.invalid")).status_code == 200
    finally:
        await engine.close()
