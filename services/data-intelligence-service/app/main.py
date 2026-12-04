"""Axios read boundary for independently hosted OpenMetadata instances."""

import asyncio
from contextlib import asynccontextmanager
import json
import logging
import os
import re
from time import monotonic
from urllib.parse import quote, urlsplit
from uuid import UUID

from fastapi import FastAPI, HTTPException, Request
import httpx

from shared.integrations.metadata_contract import MetadataCall
from shared.service_boundary import ServiceBoundary

log = logging.getLogger("axios.data_intelligence")

COLLECTIONS = {
    "database": ("databases", "database_search_index"),
    "databaseSchema": ("databaseSchemas", "database_schema_search_index"),
    "table": ("tables", "table_search_index"),
    "pipeline": ("pipelines", "pipeline_search_index"),
    "dashboard": ("dashboards", "dashboard_search_index"),
    "glossaryTerm": ("glossaryTerms", "glossary_term_search_index"),
    "classification": ("classifications", "classification_search_index"),
    "policy": ("policies", "policy_search_index"),
}
FIELDS = {
    "database": "owners,tags", "databaseSchema": "owners,tags",
    "table": "owners,tags,columns,tableConstraints",
    "pipeline": "owners,tags,tasks", "dashboard": "owners,tags,charts",
    "glossaryTerm": "owners,tags,synonyms,relatedTerms", "classification": "owners",
    "policy": "owners,rules",
}


def origins():
    config = json.loads(os.getenv("AXIOS_METADATA_ORIGINS") or "{}")
    result = {}
    for tenant, origin in config.items():
        parsed = urlsplit(origin)
        local = os.getenv("AXIOS_METADATA_LOCAL") == "1" and origin.rstrip("/") == "http://om-server:8585"
        if (parsed.scheme != "https" and not local) or not parsed.hostname or any(
            (parsed.username, parsed.password, parsed.query, parsed.fragment, parsed.path.rstrip("/"))
        ):
            raise ValueError("Invalid configured metadata origin")
        value = origin.rstrip("/")
        if value in result.values():
            raise ValueError("Each organization must have its own OpenMetadata instance")
        result[UUID(tenant)] = value
    return result


def pick(data, keys):
    return {key: data[key] for key in keys.split() if key in data}


def references(data, maximum=30):
    return [pick(item, "id type name displayName fullyQualifiedName tagFQN") for item in (data or [])[:maximum]]


def entity_view(data, kind):
    item = pick(data, "id name displayName fullyQualifiedName description updatedAt version entityStatus tableType synonyms")
    item["kind"] = kind
    for field in ("owners", "tags", "relatedTerms", "charts", "tasks"):
        item[field] = references(data.get(field))
    item["columns"] = [
        pick(column, "name fullyQualifiedName dataType dataTypeDisplay description constraint")
        | {"tags": references(column.get("tags"))}
        for column in (data.get("columns") or [])[:200]
    ]
    item["rules"] = [pick(rule, "name description effect operations resources") for rule in (data.get("rules") or [])[:50]]
    section = {"glossaryTerm": "glossary", "classification": "governance", "policy": "governance"}.get(kind, "catalog")
    item["citation"] = {
        "title": item.get("fullyQualifiedName", item.get("name", "")),
        "href": f"/workspace/data-intelligence/{section}?kind={kind}&asset={UUID(str(item['id']))}",
        "version": item.get("version"),
        "updatedAt": item.get("updatedAt"),
    }
    return item


def summary(item):
    return item | {
        "description": (item.get("description") or "")[:1200],
        "columns": [], "rules": [], "tasks": [], "charts": [],
    }


class Backend:
    def __init__(self, client, configured):
        self.client = client
        self.origins = configured
        self.calls = asyncio.Semaphore(12)
        self.requests = asyncio.Semaphore(4)
        self.failures = {}

    async def get(self, origin, path, token=None, params=None):
        failures, retry_at = self.failures.get(origin, (0, 0))
        if retry_at > monotonic():
            raise HTTPException(503, "OpenMetadata temporarily unavailable")
        try:
            async with self.calls, self.client.stream(
                "GET", f"{origin}/api/v1/{path}", params=params,
                headers={"Authorization": f"Bearer {token}"} if token else {},
            ) as response:
                if response.status_code in (401, 403):
                    raise HTTPException(403, "OpenMetadata access denied or expired")
                if response.status_code == 404:
                    raise HTTPException(404, "OpenMetadata resource unavailable")
                response.raise_for_status()
                body = bytearray()
                async for chunk in response.aiter_bytes():
                    body.extend(chunk)
                    if len(body) > 2_000_000:
                        raise HTTPException(502, "OpenMetadata response exceeds the read limit")
                data = json.loads(body)
        except (httpx.HTTPError, ValueError) as exc:
            failures += 1
            self.failures[origin] = (failures if failures < 3 else 0, monotonic() + 15 if failures >= 3 else 0)
            log.warning(
                "OpenMetadata request failed (%s, status=%s)", type(exc).__name__,
                exc.response.status_code if isinstance(exc, httpx.HTTPStatusError) else None,
            )
            raise HTTPException(503, "OpenMetadata temporarily unavailable") from None
        self.failures.pop(origin, None)
        return data

    async def entity(self, origin, kind, asset, token):
        collection, _ = COLLECTIONS[kind]
        row = await self.get(origin, f"{collection}/{UUID(str(asset))}", token, {"fields": FIELDS[kind]})
        if row.get("deleted"):
            raise HTTPException(404, "OpenMetadata resource unavailable")
        return entity_view(row, kind)

    async def visible(self, origin, candidates, token):
        async def try_entity(kind, asset):
            try:
                return await self.entity(origin, kind, asset, token)
            except HTTPException as exc:
                if exc.status_code not in (403, 404):
                    raise
                return None

        # Resolve each search/lineage reference with the current user's token.
        rows = await asyncio.gather(
            *(try_entity(kind, asset) for kind, asset in candidates), return_exceptions=True,
        )
        for row in rows:
            if isinstance(row, BaseException):
                raise row
        return [row for row in rows if row is not None]

    async def run(self, call):
        origin = self.origins.get(call.tenant)
        if not origin:
            raise HTTPException(409, "No OpenMetadata instance assigned to this organization")
        query = call.query
        if query.operation == "check":
            version = await self.get(origin, "system/version")
            return {"version": version.get("version"), "status": "available"}
        if not call.token:
            raise HTTPException(409, "Connect your OpenMetadata account first")
        token = call.token.get_secret_value()
        user = await self.get(origin, "users/loggedInUser", token)
        if user.get("email", "").casefold() != call.email.casefold() or user.get("isBot") or user.get("isAdmin"):
            raise HTTPException(403, "Use a non-admin OpenMetadata account with your workspace email")
        if query.operation == "identity":
            return {"status": "connected"}
        if query.operation == "search":
            _, index = COLLECTIONS[query.kind]
            terms = " ".join(re.findall(r"[\w. -]+", query.query, re.UNICODE)).strip()
            result = await self.get(origin, "search/query", token, {
                "index": index, "q": terms or "*", "from": query.offset, "size": query.limit,
            })
            hits = result.get("hits", {}).get("hits", [])[:query.limit]
            items = await self.visible(origin, [(query.kind, hit["_id"]) for hit in hits], token)
            return {
                "items": [summary(item) for item in items],
                "nextOffset": query.offset + query.limit if len(hits) == query.limit and query.offset + query.limit <= 200 else None,
            }

        item = await self.entity(origin, query.kind, query.id, token)
        if query.operation == "entity":
            return item
        if query.operation == "quality":
            result = await self.get(origin, "dataQuality/testCases", token, {
                "entityLink": f"<#E::table::{item['fullyQualifiedName']}>", "fields": "testCaseResult", "limit": 25,
            })
            tests = []
            for test in result.get("data", [])[:25]:
                latest = test.get("testCaseResult") or {}
                tests.append(pick(test, "id name description testCaseStatus") | {
                    "latest": pick(latest, "timestamp testCaseStatus"),
                })
            fqn = quote(item["fullyQualifiedName"], safe="")
            profile = await self.get(origin, f"tables/{fqn}/tableProfile/latest", token, {"includeColumnProfile": "false"})
            measurements = pick(profile.get("profile") or {}, "timestamp rowCount columnCount profileSample")
            for field in ("rowCount", "columnCount"):
                value = measurements.get(field)
                if isinstance(value, (int, float)) and value < 0:
                    measurements.pop(field)
            return {"resource": item, "tests": tests, "profile": measurements}

        lineage = await self.get(origin, f"lineage/{query.kind}/{query.id}", token, {
            "upstreamDepth": query.depth, "downstreamDepth": query.depth,
        })
        candidate = {str(ref["id"]): ref["type"] for ref in lineage.get("nodes", []) if ref.get("type") in COLLECTIONS}
        nodes = [item] + await self.visible(origin, [(kind, asset) for asset, kind in list(candidate.items())[:24] if asset != str(query.id)], token)
        allowed = {node["id"]: node for node in nodes}
        edges = []
        for direction in ("upstreamEdges", "downstreamEdges"):
            for edge in lineage.get(direction, [])[:80]:
                if edge.get("fromEntity") in allowed and edge.get("toEntity") in allowed:
                    source = allowed[edge["fromEntity"]].get("fullyQualifiedName", "") + "."
                    destination = allowed[edge["toEntity"]].get("fullyQualifiedName", "") + "."
                    columns = []
                    for column in ((edge.get("lineageDetails") or {}).get("columnsLineage") or [])[:50]:
                        target = column.get("toColumn", "")
                        inputs = [item for item in column.get("fromColumns", []) if source != "." and item.startswith(source)]
                        if inputs and destination != "." and target.startswith(destination):
                            columns.append({"fromColumns": inputs, "toColumn": target})
                    edges.append(pick(edge, "fromEntity toEntity") | {
                        "direction": direction, "columns": columns,
                    })
        reachable = {str(query.id)}
        for _ in range(query.depth):
            reachable |= {
                edge["toEntity"] if edge["fromEntity"] in reachable else edge["fromEntity"]
                for edge in edges if edge["fromEntity"] in reachable or edge["toEntity"] in reachable
            }
        return {
            "resource": item,
            "nodes": [summary(node) for node in nodes if node["id"] in reachable],
            "edges": [edge for edge in edges if edge["fromEntity"] in reachable and edge["toEntity"] in reachable],
            "truncated": len(candidate) > 24,
        }


@asynccontextmanager
async def lifespan(app):
    async with httpx.AsyncClient(
        timeout=httpx.Timeout(3, connect=1), trust_env=False, follow_redirects=False,
        limits=httpx.Limits(max_connections=12, max_keepalive_connections=8),
    ) as client:
        app.state.backend = Backend(client, origins())
        yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(ServiceBoundary, service="metadata")


@app.post("/internal/metadata/read")
async def read(body: MetadataCall, request: Request):
    backend = request.app.state.backend
    if backend.requests.locked():
        raise HTTPException(503, "Data Intelligence is busy", {"Retry-After": "2"})
    try:
        async with backend.requests, asyncio.timeout(5):
            return await backend.run(body)
    except TimeoutError:
        raise HTTPException(504, "OpenMetadata read timed out") from None
    except (KeyError, TypeError, ValueError):
        raise HTTPException(502, "Unexpected OpenMetadata response") from None
