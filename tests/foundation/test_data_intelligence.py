"""Opt-in metadata cannot bypass Axios scope or live OpenMetadata authorization."""

from importlib import import_module
from uuid import uuid4

from fastapi import HTTPException
import httpx
import pytest

from shared.integrations import tools
from shared.integrations.metadata_contract import MetadataCall


@pytest.mark.asyncio
async def test_index_results_are_rechecked_with_caller_token(monkeypatch):
    module = import_module("services.data-intelligence-service.app.main")
    tenant, visible, revoked = uuid4(), uuid4(), uuid4()
    origin = "https://assigned.invalid"
    monkeypatch.setenv("AXIOS_METADATA_ORIGINS", f'{{"{tenant}":"{origin}"}}')
    seen = []

    def respond(request):
        assert request.url.host == "assigned.invalid"
        assert request.headers["authorization"] == "Bearer source-user"
        seen.append(request.url.path)
        if request.url.path.endswith("/users/loggedInUser"):
            return httpx.Response(200, json={"email": "owner@example.test", "isAdmin": False})
        if request.url.path.endswith("/search/query"):
            return httpx.Response(200, json={"hits": {"hits": [
                {"_id": str(visible), "_source": {"description": "stale"}},
                {"_id": str(revoked), "_source": {"name": "restricted"}},
            ]}})
        if request.url.path.endswith(str(visible)):
            return httpx.Response(200, json={"id": str(visible), "name": "Authorized", "sampleData": ["private"]})
        return httpx.Response(403)

    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
        backend = module.Backend(client, module.origins())
        body = MetadataCall(tenant=tenant, email="owner@example.test", token="source-user", query={})
        result = await backend.run(body)
        assert [row["id"] for row in result["items"]] == [str(visible)]
        assert "sampleData" not in result["items"][0]
        assert any(path.endswith(str(revoked)) for path in seen)
        with pytest.raises(HTTPException, match="No OpenMetadata instance"):
            await backend.run(body.model_copy(update={"tenant": uuid4()}))
        with pytest.raises(HTTPException, match="non-admin OpenMetadata account"):
            await backend.run(body.model_copy(update={"email": "other@example.test"}))


def test_metadata_tools_need_explicit_entitlement():
    caller = {"applications": ["search"], "permissions": ["workspace.read", "query.run"]}
    assert "metadata_search" not in tools.allowed(caller)
    caller["applications"].append("data-intelligence")
    assert {"metadata_search", "metadata_lineage", "metadata_quality"} <= set(tools.allowed(caller))
    with pytest.raises(HTTPException):
        tools.metadata_query("metadata_search", {"query": "pumps", "url": "https://other.invalid"})


