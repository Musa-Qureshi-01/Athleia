"""Integration-owned OpenMetadata registration and authorized reads."""

from functools import lru_cache
import os
import re
from urllib.parse import urlsplit
from uuid import UUID

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.routing import APIRoute
import httpx
from pydantic import Field

from shared.auth.foundation.store import transaction
from shared.service_boundary import service_key
from .boundary import Payload, record, scope
from .metadata_contract import MetadataCredential, MetadataQuery
from .providers import seal, unseal

class MetadataRoute(APIRoute):
    def get_route_handler(self):
        handle = super().get_route_handler()

        async def validated(request):
            try:
                return await handle(request)
            except RequestValidationError:
                raise HTTPException(422, "Invalid Data Intelligence input") from None

        return validated


router = APIRouter(prefix="/api/v1/data-intelligence", route_class=MetadataRoute)
APP = "data-intelligence"


def enabled(ctx):
    return ctx["realm"] == "organizational" and APP in ctx["applications"] and "workspace.read" in ctx["permissions"]


def check(ctx):
    if not enabled(ctx):
        raise HTTPException(403, "Data Intelligence access denied")


def bound(ctx):
    return f"metadata/{ctx['tenant_id']}/{ctx['workspace_id']}/{ctx['user_id']}"


@lru_cache(maxsize=1)
def client():
    return httpx.Client(
        trust_env=False, follow_redirects=False, timeout=httpx.Timeout(6, connect=1),
        limits=httpx.Limits(max_connections=8, max_keepalive_connections=4),
    )


def upstream(ctx, query, token=None):
    check(ctx)
    address = os.getenv("AXIOS_METADATA_SERVICE_URL", "")
    key = service_key("metadata")
    target = urlsplit(address)
    if (
        target.scheme not in ("http", "https") or not target.hostname
        or target.username or target.password or target.query or target.fragment or target.path.rstrip("/")
        or len(key) < 32
    ):
        raise HTTPException(503, "Data Intelligence service is offline")
    try:
        result = client().post(
            address.rstrip("/") + "/internal/metadata/read",
            headers={"X-Axios-Service": key},
            json={"tenant": str(ctx["tenant_id"]), "email": ctx["email"], "query": query.model_dump(mode="json"), "token": token},
        )
        result.raise_for_status()
        return result.json()
    except httpx.HTTPStatusError as exc:
        code = exc.response.status_code
        detail = {
            403: "OpenMetadata access denied or expired",
            404: "Metadata resource unavailable",
            409: "OpenMetadata is not configured for this workspace or account",
            504: "OpenMetadata read timed out",
        }
        if code in detail:
            raise HTTPException(code, detail[code]) from None
    except (httpx.HTTPError, ValueError):
        pass
    raise HTTPException(503, "OpenMetadata temporarily unavailable")


def params(ctx):
    return ctx["tenant_id"], ctx["workspace_id"]


def connection_row(db, ctx):
    return db.execute(
        """select c.created_at, a.ciphertext from integrations.metadata_connections c
           left join integrations.metadata_credentials a using(tenant_id,workspace_id)
           where c.tenant_id=%s and c.workspace_id=%s""",
        params(ctx),
    ).fetchone()


def credential(db, ctx):
    check(ctx)
    row = connection_row(db, ctx)
    if not row or not row["ciphertext"]:
        raise HTTPException(409, "Connect your OpenMetadata account first")
    return bytes(row["ciphertext"])


def execute(ctx, query, ciphertext):
    return upstream(ctx, query, unseal(ciphertext, bound(ctx)))


def verify_read(db, ctx, ciphertext):
    if credential(db, ctx) != ciphertext:
        raise HTTPException(403, "Metadata credential changed. Retry the request.")


@router.get("/connection")
def connection(request: Request):
    with transaction(request.state.audit_id) as db:
        ctx = scope(db, request)
        check(ctx)
        row = connection_row(db, ctx)
    return {
        "registered": row is not None, "credentialStored": bool(row and row["ciphertext"]),
        "runtimeConfigured": bool(os.getenv("AXIOS_METADATA_SERVICE_URL") and len(service_key("metadata")) >= 32),
    }


@router.post("/connection", status_code=201)
def register(request: Request):
    with transaction(request.state.audit_id) as db:
        ctx = scope(db, request, manage=True)
        check(ctx)
    status = upstream(ctx, MetadataQuery(operation="check"))
    with transaction(request.state.audit_id) as db:
        ctx = scope(db, request, manage=True)
        check(ctx)
        db.execute(
            "insert into integrations.metadata_connections(tenant_id,workspace_id) values(%s,%s) on conflict do nothing",
            params(ctx),
        )
        record(db, "metadata.connection.registered", ctx["workspace_id"])
    return status


@router.delete("/connection", status_code=204)
def unregister(request: Request):
    with transaction(request.state.audit_id) as db:
        ctx = scope(db, request, manage=True)
        check(ctx)
        db.execute("delete from integrations.metadata_connections where tenant_id=%s and workspace_id=%s", params(ctx))
        record(db, "metadata.connection.removed", ctx["workspace_id"])
    return Response(status_code=204)


@router.put("/credential", status_code=204)
def connect(request: Request, body: MetadataCredential):
    with transaction(request.state.audit_id) as db:
        ctx = scope(db, request)
        check(ctx)
        row = connection_row(db, ctx)
        if not row:
            raise HTTPException(409, "Register an OpenMetadata instance first")
        registration = row["created_at"]
    raw = body.token.get_secret_value()
    upstream(ctx, MetadataQuery(operation="identity"), raw)
    encrypted = seal(raw, bound(ctx))
    with transaction(request.state.audit_id) as db:
        current = scope(db, request)
        check(current)
        row = connection_row(db, current)
        if not row or row["created_at"] != registration or bound(current) != bound(ctx) or current["email"] != ctx["email"]:
            raise HTTPException(409, "Metadata access changed during connection")
        db.execute(
            """insert into integrations.metadata_credentials(tenant_id,workspace_id,principal_id,ciphertext)
               values(%s,%s,%s,%s)
               on conflict (tenant_id,workspace_id,principal_id) do update
               set ciphertext=excluded.ciphertext,updated_at=now()""",
            (*params(current), current["user_id"], encrypted),
        )
        record(db, "metadata.credential.linked", current["workspace_id"])
    return Response(status_code=204)


@router.delete("/credential", status_code=204)
def disconnect(request: Request):
    with transaction(request.state.audit_id) as db:
        ctx = scope(db, request)
        check(ctx)
        db.execute(
            "delete from integrations.metadata_credentials where tenant_id=%s and workspace_id=%s and principal_id=%s",
            (*params(ctx), ctx["user_id"]),
        )
        record(db, "metadata.credential.removed", ctx["workspace_id"])
    return Response(status_code=204)


def fetch(request, query):
    if query.operation in ("identity", "check"):
        raise HTTPException(422, "Invalid metadata read")
    with transaction(request.state.audit_id) as db:
        ctx = scope(db, request)
        encrypted = credential(db, ctx)
    result = execute(ctx, query, encrypted)
    with transaction(request.state.audit_id) as db:
        current = scope(db, request)
        verify_read(db, current, encrypted)
        if query.operation == "entity" and query.kind == "table":
            result["assets"] = db.execute(
                """select a.id,a.asset_key,a.site_key from integrations.metadata_asset_links l
                   join assets.registry a on (a.tenant_id,a.workspace_id,a.id)=(l.tenant_id,l.workspace_id,l.asset_id)
                   where l.metadata_id=%s order by a.asset_key limit 30""",
                (query.id,),
            ).fetchall()
    return result


@router.post("/read")
def read(request: Request, body: MetadataQuery):
    return fetch(request, body)


class MetadataQuestion(Payload):
    question: str = Field(min_length=2, max_length=400)
    target: UUID | None = None


@router.post("/ask")
def ask(request: Request, body: MetadataQuestion):
    """An explicit optional Assistant tool. Source strings are displayed as data."""
    question = body.question.strip()
    term = re.search(r"\"([^\"]+)\"|\x60([^\x60]+)\x60|\b([\w-]+(?:\.[\w-]+){1,7})\b", question)
    if body.target:
        query = MetadataQuery(operation="entity", id=body.target)
    else:
        words = re.findall(r"[\w-]+", question.casefold())
        omit = {"who", "what", "which", "where", "how", "is", "are", "the", "a", "of", "for", "in", "mean", "does", "tell", "me", "show", "list", "find", "describe", "definition", "owner", "owns", "table", "tables", "upstream", "downstream", "lineage", "quality", "checks", "about", "glossary", "term", "business"}
        lookup = next((part for part in term.groups() if part), "") if term else " ".join(word for word in words if word not in omit)
        query = MetadataQuery(kind="glossaryTerm" if {"definition", "glossary", "mean"} & set(words) else "table", query=lookup[:160], limit=5)
    result = fetch(request, query)
    rows = [result] if body.target else result["items"]
    if not rows:
        return {"answer": "OpenMetadata returned no accessible matches. Try an exact name or select a resource in Data Catalog.", "citations": []}
    if len(rows) > 1:
        return {"answer": "More than one resource matched. Select a source or ask using its full name.", "citations": [item["citation"] for item in rows]}
    item = rows[0]
    title = item["citation"]["title"]
    answer = item.get("description") or "No description recorded."
    if re.search(r"\b(owner|owns|ownership)\b", question.casefold()):
        owners = [owner.get("displayName") or owner.get("name") for owner in item["owners"]]
        answer = "Owners: " + ", ".join(filter(None, owners)) if any(owners) else "No owner recorded."
    if item["kind"] == "table" and re.search(r"\b(quality|freshness|profile)\b", question.casefold()):
        quality = fetch(request, MetadataQuery(operation="quality", id=item["id"]))
        statuses = [f"{test['name']}: {test['latest'].get('testCaseStatus') or test.get('testCaseStatus') or 'No result'}" for test in quality["tests"]]
        profiled = " The latest profile contains a row count of " + str(quality["profile"]["rowCount"]) + "." if "rowCount" in quality["profile"] else ""
        answer = (", ".join(statuses) if statuses else "No quality checks recorded.") + profiled
    if item["kind"] == "table" and re.search(r"\b(lineage|upstream|downstream|impact)\b", question.casefold()):
        lineage = fetch(request, MetadataQuery(operation="lineage", id=item["id"]))
        nodes = {node["id"]: node["citation"]["title"] for node in lineage["nodes"]}
        edges = [f"{nodes[edge['fromEntity']]} → {nodes[edge['toEntity']]}" for edge in lineage["edges"]]
        answer = "\n".join(edges) if edges else "No authorized lineage edges were returned."
        return {"answer": f"{title}\n{answer}", "citations": [node["citation"] for node in lineage["nodes"]]}
    return {"answer": f"{title}\n{answer}", "citations": [item["citation"]]}


class AssetLink(Payload):
    metadata_id: UUID
    asset_id: UUID


@router.put("/asset-link", status_code=204)
def link(request: Request, body: AssetLink):
    fetch(request, MetadataQuery(operation="entity", kind="table", id=body.metadata_id))
    with transaction(request.state.audit_id) as db:
        ctx = scope(db, request, manage=True)
        check(ctx)
        if not db.execute("select 1 from assets.registry where id=%s", (body.asset_id,)).fetchone():
            raise HTTPException(404, "Canonical asset unavailable")
        db.execute(
            """insert into integrations.metadata_asset_links(tenant_id,workspace_id,metadata_id,asset_id)
               values(%s,%s,%s,%s) on conflict do nothing""",
            (*params(ctx), body.metadata_id, body.asset_id),
        )
        record(db, "metadata.asset.linked", body.metadata_id)
    return Response(status_code=204)


@router.delete("/asset-link/{metadata_id}/{asset_id}", status_code=204)
def unlink(request: Request, metadata_id: UUID, asset_id: UUID):
    with transaction(request.state.audit_id) as db:
        ctx = scope(db, request, manage=True)
        check(ctx)
        db.execute(
            "delete from integrations.metadata_asset_links where tenant_id=%s and workspace_id=%s and metadata_id=%s and asset_id=%s",
            (*params(ctx), metadata_id, asset_id),
        )
        record(db, "metadata.asset.unlinked", metadata_id)
    return Response(status_code=204)
