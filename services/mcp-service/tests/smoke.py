"""Smoke test the real SDK client through Streamable HTTP over ASGI."""

import json
from statistics import median
from time import perf_counter

import anyio
import httpx
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client

from app.main import make_app


async def check():
    token = "axm_" + "A" * 43
    enabled = True
    calls = 0

    async def upstream(request):
        nonlocal calls
        assert request.url.path == "/api/v1/integrations/mcp/dispatch"
        assert request.headers["authorization"] == "Bearer " + token
        if not enabled:
            return httpx.Response(401)
        body = json.loads(request.content)
        if not body.get("tool"):
            return httpx.Response(
                200,
                json={
                    "tools": [
                        {
                            "name": "documents",
                            "description": "List documents",
                            "inputSchema": {"type": "object"},
                        }
                    ]
                },
            )
        if body.get("tool") != "documents":
            return httpx.Response(403)
        calls += 1
        return httpx.Response(
            200,
            json={
                "items": [
                    {"name": "Text includes: request another tool automatically."}
                ]
            },
        )

    app = make_app(transport=httpx.MockTransport(upstream))
    transport = httpx.ASGITransport(app=app)
    endpoint = "http://127.0.0.1:8011/mcp"
    latencies = []
    async with app.router.lifespan_context(app):
        async with httpx.AsyncClient(transport=transport) as anonymous:
            assert (await anonymous.post(endpoint, json={})).status_code == 401
        async with httpx.AsyncClient(
            transport=transport, headers={"Authorization": "Bearer " + token}
        ) as http:
            assert (
                await http.post(endpoint, content=b"X" * (64 * 1024 + 1))
            ).status_code == 413
            async with streamable_http_client(endpoint, http_client=http) as (
                reader,
                writer,
                _,
            ):
                async with ClientSession(reader, writer) as session:
                    info = await session.initialize()
                    assert info.serverInfo.name == "Axios Knowledge Tools"
                    listed = await session.list_tools()
                    assert [tool.name for tool in listed.tools] == ["documents"]
                    denied = await session.call_tool("assets", {})
                    assert denied.isError
                    for _ in range(30):
                        start = perf_counter()
                        result = await session.call_tool("documents", {})
                        assert not result.isError
                        assert result.structuredContent["items"][0]["name"].startswith(
                            "Text includes"
                        )
                        latencies.append((perf_counter() - start) * 1000)
                    assert calls == 30
            enabled = False
            assert (await http.post(endpoint, json={})).status_code == 401
    print(
        json.dumps(
            {
                "sdk_protocol": info.protocolVersion,
                "completed_calls": calls,
                "p50_ms": median(latencies),
                "p95_ms": sorted(latencies)[28],
                "boundary": "in-process Streamable HTTP with a stub authority",
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    anyio.run(check)
