"""Authenticated routes at the gateway. Object locators are resolved exclusively through RLS."""

from hashlib import sha256
import os
from typing import Literal
from urllib.parse import quote
from uuid import UUID, uuid4

from fastapi import APIRouter, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from . import objects
from .repository import DOCS, list_docs, locator, one, unit
from . import graph, retrieval

router = APIRouter(prefix="/api/v1")
Visibility = Literal["private", "workspace", "collection"]


class Upload(BaseModel):
    filename: str = Field(min_length=1, max_length=200)
    size: int = Field(ge=1, le=objects.MAX_BYTES)
    sha256: str = Field(pattern=r"^[0-9a-f]{64}$")
    request_key: UUID
    title: str | None = Field(default=None, min_length=1, max_length=240)
    document_id: UUID | None = None
    collection_id: UUID | None = None
    visibility: Visibility = "private"


def begin(req, data):
    objects.validate_filename(data.filename)
    if data.size > min(
        objects.MAX_BYTES, int(os.getenv("AXIOS_UPLOAD_LIMIT", str(objects.MAX_BYTES)))
    ):
        raise HTTPException(413, "File exceeds upload limit")
    backend, bucket = objects.storage_config()
    with unit(req) as (db, _):
        v = db.execute(
            "select knowledge.begin_upload(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) as id",
            (
                data.request_key,
                data.document_id,
                data.collection_id,
                data.title or data.filename,
                data.visibility,
                data.filename,
                data.size,
                data.sha256,
                backend,
                bucket,
            ),
        ).fetchone()["id"]
        row = locator(db, v)
        return {
            "version_id": v,
            "document_id": row["document_id"],
            "state": row["state"],
            "expires_at": row["expires_at"],
        }


@router.post("/ingest/uploads", status_code=201)
def start_upload(data: Upload, request: Request):
    return begin(request, data)


def complete(req, version, content):
    with unit(req) as (db, _):
        db.execute("select knowledge.lock_upload(%s)", (version,))
        row = locator(db, version)
        objects.validate_bytes(content, row)
        if row["state"] == "uploading":
            try:
                objects.write(row, content)
            except HTTPException:
                raise
            except Exception:
                raise HTTPException(503, "Private storage unavailable") from None
            db.execute("select knowledge.complete_upload(%s)", (version,))
        return {
            "document_id": row["document_id"],
            "version_id": version,
            "filename": row["filename"],
            "file_hash": row["sha256"],
            "size_bytes": row["bytes"],
            "processing_state": (
                "stored" if row["state"] == "uploading" else row["state"]
            ),
        }


@router.put("/ingest/uploads/{version}/content")
async def put_content(version: UUID, request: Request):
    content = bytearray()
    async for part in request.stream():
        if len(content) + len(part) > objects.MAX_BYTES:
            raise HTTPException(413, "File exceeds upload limit")
        content.extend(part)
    return await run_in_threadpool(complete, request, version, bytes(content))


@router.post("/ingest/documents/upload", status_code=202)
async def multipart_upload(request: Request):
    from starlette.formparsers import MultiPartParser, MultiPartException
    from starlette.datastructures import UploadFile as ParsedUpload

    async def bounded_stream():
        total = 0
        async for part in request.stream():
            total += len(part)
            if total > objects.MAX_BYTES + 65536:
                raise MultiPartException("Upload too large")
            yield part

    try:
        form = await MultiPartParser(
            request.headers, bounded_stream(), max_files=1, max_fields=0
        ).parse()
    except MultiPartException:
        raise HTTPException(413, "Invalid or oversized upload") from None
    try:
        file = form.get("file")
        if not isinstance(file, ParsedUpload):
            raise HTTPException(422, "File required")
        content = await file.read(objects.MAX_BYTES + 1)
        if not content or len(content) > objects.MAX_BYTES:
            raise HTTPException(413, "Empty or oversized file")
        try:
            k = (
                UUID(request.headers["idempotency-key"])
                if "idempotency-key" in request.headers
                else uuid4()
            )
        except ValueError:
            raise HTTPException(422, "Invalid request key") from None
        filename = file.filename or ""
        objects.validate_filename(filename)
        receipt = await run_in_threadpool(
            begin,
            request,
            Upload(
                filename=filename,
                size=len(content),
                sha256=sha256(content).hexdigest(),
                request_key=k,
            ),
        )
        return {
            "data": await run_in_threadpool(
                complete, request, receipt["version_id"], content
            )
        }
    finally:
        await form.close()


@router.get("/ingest/documents")
def documents(
    request: Request,
    collection: UUID | None = None,
    before: UUID | None = None,
    limit: int = Query(100, ge=1, le=200),
):
    with unit(request) as (db, _):
        return list_docs(db, collection, before, limit)


@router.get("/ingest/documents/{document}")
def details(document: UUID, request: Request):
    with unit(request) as (db, _):
        doc = one(db.execute(DOCS + " where d.id=%s", (document,)).fetchone())
        versions = db.execute(
            """select v.id,v.ordinal,v.filename,v.state,v.sha256,v.bytes,v.created_at,j.id as job_id,j.state as job_state,j.stage,j.attempts,j.error_code,
          exists(select from knowledge.chunks c where c.version_id=v.id and c.generation=v.active_generation) as has_preview
          from knowledge.versions v left join knowledge.jobs j on j.version_id=v.id and j.operation='index'
          where v.document_id=%s order by ordinal desc limit 100""",
            (document,),
        ).fetchall()
        return {**doc, "versions": versions}


@router.get("/ingest/versions/{version}/download")
def download(version: UUID, request: Request):
    with unit(request) as (db, _):
        row = locator(db, version)
        if row["state"] == "uploading":
            raise HTTPException(409, "Upload is incomplete")
        try:
            content = objects.read(row)
        except Exception:
            raise HTTPException(503, "Private object unavailable") from None
        return Response(
            content,
            media_type="application/octet-stream",
            headers={
                "Content-Disposition": "attachment; filename*=UTF-8''"
                + quote(row["filename"], safe=""),
                "X-Content-Type-Options": "nosniff",
                "Cache-Control": "private, no-store",
                "Content-Security-Policy": "sandbox",
            },
        )


@router.post("/ingest/versions/{version}/reprocess", status_code=202)
def reprocess(version: UUID, request: Request):
    with unit(request) as (db, _):
        locator(db, version)
        return db.execute(
            "select knowledge.reprocess(%s) as job_id", (version,)
        ).fetchone()


@router.get("/ingest/versions/{version}/structure")
def structure(
    version: UUID,
    request: Request,
    offset: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=50),
    generation: UUID | None = None,
):
    with unit(request) as (db, _):
        v = locator(db, version)
        return db.execute(
            """select a.generation,b.ordinality-1 as source_ref,b.item-'image' as element,
            b.item ? 'image' as has_image from knowledge.artifacts a,
            lateral jsonb_array_elements(a.structure->'blocks') with ordinality b(item,ordinality)
            where a.version_id=%s and a.generation=%s order by b.ordinality offset %s limit %s""",
            (version, generation or v["active_generation"], offset, limit),
        ).fetchall()


@router.get("/ingest/versions/{version}/figure/{index}")
def figure(version: UUID, index: int, request: Request, generation: UUID | None = None):
    import base64

    if index < 0 or index >= 10000:
        raise HTTPException(404, "Figure unavailable")
    with unit(request) as (db, _):
        v = locator(db, version)
        row = one(
            db.execute(
                """select structure->'blocks'->%s::int->'image' as image from knowledge.artifacts
            where version_id=%s and generation=%s""",
                (index, version, generation or v["active_generation"]),
            ).fetchone()
        )
        img = one(row["image"])
        return Response(
            base64.b64decode(img["data"], validate=True),
            media_type=img["mime"],
            headers={
                "Cache-Control": "private, no-store",
                "X-Content-Type-Options": "nosniff",
            },
        )


@router.get("/ingest/versions/{version}/preview")
def preview(version: UUID, request: Request):
    with unit(request) as (db, _):
        locator(db, version)
        return db.execute(
            "select c.id,c.page,c.section,c.start_offset,c.content,c.source_ref,c.parent_chunk_id from knowledge.chunks c join knowledge.versions v on v.id=c.version_id and v.active_generation=c.generation where c.version_id=%s order by c.ordinal limit 20",
            (version,),
        ).fetchall()


class Change(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=240)
    visibility: Visibility | None = None
    lifecycle: Literal["active", "archived", "deleted"] | None = None


@router.patch("/ingest/documents/{document}")
def change(document: UUID, data: Change, request: Request):
    with unit(request) as (db, _):
        db.execute(
            "select knowledge.change_document(%s,%s,%s,%s)",
            (document, data.title, data.visibility, data.lifecycle),
        )
        return {"updated": True}


class Collection(BaseModel):
    name: str = Field(min_length=1, max_length=240)
    description: str = Field(default="", max_length=2048)
    visibility: Literal["private", "workspace"] = "private"


@router.post("/ingest/collections", status_code=201)
def create_collection(data: Collection, request: Request):
    with unit(request) as (db, ctx):
        return db.execute(
            """insert into knowledge.collections(tenant_id,workspace_id,creator,name,description,visibility)
        values(%s,%s,%s,%s,%s,%s) returning id""",
            (
                ctx["tenant_id"],
                ctx["workspace_id"],
                ctx["user_id"],
                data.name,
                data.description,
                data.visibility,
            ),
        ).fetchone()


@router.get("/ingest/collections")
def collections(request: Request):
    with unit(request) as (db, _):
        return db.execute(
            "select id,name,description,visibility from knowledge.collections order by name,id limit 200"
        ).fetchall()


class Grant(BaseModel):
    document_id: UUID | None = None
    collection_id: UUID | None = None
    principal_id: UUID | None = None
    org_role: Literal["owner", "admin", "member", "viewer"] | None = None
    enabled: bool


@router.put("/ingest/access")
def grant(data: Grant, request: Request):
    with unit(request) as (db, _):
        db.execute(
            "select knowledge.share_resource(%s,%s,%s,%s,%s)",
            (
                data.document_id,
                data.collection_id,
                data.principal_id,
                data.org_role,
                data.enabled,
            ),
        )
        return {"updated": True}


@router.get("/ingest/documents/{document}/access")
def grants(document: UUID, request: Request):
    with unit(request) as (db, _):
        one(
            db.execute(
                "select id from knowledge.documents where id=%s and knowledge.doc_access(id,true)",
                (document,),
            ).fetchone()
        )
        return db.execute(
            "select principal_id,org_role from knowledge.grants where document_id=%s",
            (document,),
        ).fetchall()


@router.post("/ingest/jobs/{job}/retry")
def retry(job: UUID, request: Request):
    with unit(request) as (db, _):
        if not db.execute("select knowledge.retry_job(%s) as ok", (job,)).fetchone()[
            "ok"
        ]:
            raise HTTPException(409, "Job cannot be retried")
        return {"state": "pending"}


class SearchFilters(BaseModel):
    model_config = {"extra": "forbid"}
    document_id: UUID | None = None
    collection_id: UUID | None = None
    page: int | None = Field(None, ge=1)
    format: str | None = Field(None, pattern=r"^[a-zA-Z0-9]{1,12}$")


class Search(BaseModel):
    query: str = Field(min_length=1, max_length=4096)
    search_type: Literal["HYBRID", "DENSE", "SPARSE", "EXACT"] = "HYBRID"
    top_k: int = Field(default=10, ge=1, le=50)
    filters: SearchFilters | None = None


@router.post("/retrieve/search")
def retrieve(data: Search, request: Request):
    with unit(request) as (db, _):
        return {
            "data": retrieval.retrieve(
                db,
                data.query,
                data.search_type,
                data.top_k,
                data.filters.model_dump(exclude_none=True) if data.filters else {},
            )
        }


class Suggest(BaseModel):
    query: str = Field(min_length=2, max_length=200)


@router.post("/retrieve/suggest")
def suggest(data: Suggest, request: Request):
    with unit(request) as (db, _):
        rows = retrieval.retrieve(
            db, data.query, "SPARSE", 4, rerank=False, suggestions=True
        )["results"]
        return {
            "results": [
                {
                    k: r[k]
                    for k in (
                        "chunk_id",
                        "document_id",
                        "version_id",
                        "document_name",
                        "section_path",
                        "page_number",
                    )
                }
                for r in rows
            ]
        }


class ReasonQuery(BaseModel):
    model_config = {"extra": "forbid"}
    query: str = Field(min_length=1, max_length=4096)
    filters: SearchFilters | None = None
    allow_external_knowledge: Literal[False] = False


@router.post("/reason/reason")
def reason(data: ReasonQuery, request: Request):
    import httpx
    from shared.service_boundary import service_key

    key = service_key("reasoning")
    if len(key) < 32:
        raise HTTPException(503, "Reasoning service unavailable")
    with unit(request) as (db, ctx):
        if "assistant" not in ctx["applications"]:
            raise HTTPException(403, "Application access denied")
        results = retrieval.retrieve(
            db,
            data.query,
            limit=4,
            filters=data.filters.model_dump(exclude_none=True) if data.filters else {},
        )["results"]
        matches = {}
        for hit in results:
            for item in [hit, *hit["context"]]:
                is_anchor = item["chunk_id"] == hit["chunk_id"]
                if is_anchor or item["chunk_id"] not in matches:
                    matches[item["chunk_id"]] = {
                        "rank": hit["rank_position"],
                        "score": hit["score"],
                        "relation": "match" if is_anchor else "context",
                        "anchor": str(hit["chunk_id"]),
                        "channels": hit["provenance"],
                    }
        ids = list(matches)
        support = graph.support_ids(results)
    with unit(request) as (db, ctx):
        if "assistant" not in ctx["applications"]:
            raise HTTPException(403, "Application access denied")
        if support:
            retrieval.checked_evidence(db, support)
        checked = retrieval.checked_evidence(db, ids)
        outgoing = [
            {
                "evidence_id": str(r["chunk_id"]),
                "relevance_score": matches[r["chunk_id"]]["score"],
                "retrieval": matches[r["chunk_id"]],
                "end_offset": r["start_offset"] + len(r["content"]),
                "content": r["content"],
                "source_name": r["document_name"],
                "document_id": str(r["document_id"]),
                "version_id": str(r["version_id"]),
                "generation": str(r["generation"]),
                "start_offset": r["start_offset"],
                "page_number": r["page_number"],
                "section_path": r["section_path"],
                "knowledge_priority": "PRIORITY_1_ENTERPRISE",
            }
            for r in checked
        ]
    try:
        with httpx.Client(timeout=15, trust_env=False) as client:
            reply = client.post(
                os.getenv("SERVICE_URL_REASONING", "http://127.0.0.1:8002").rstrip("/")
                + "/api/v1/reason",
                headers={"x-axios-service": key, "x-tenant-id": str(ctx["tenant_id"])},
                json={"query": data.query, "evidence": outgoing},
            )
            reply.raise_for_status()
            payload = reply.json()
    except (httpx.HTTPError, ValueError):
        raise HTTPException(503, "Reasoning service unavailable") from None
    with unit(request) as (db, ctx):
        if "assistant" not in ctx["applications"]:
            raise HTTPException(403, "Application access denied")
        retrieval.checked_evidence(db, list(set(ids) | support))
    return payload


@router.get("/ingest/entities/{entity}/neighbors")
def neighbors(entity: UUID, request: Request):
    with unit(request) as (db, _):
        source = one(
            db.execute(
                """select e.id,e.evidence,c.document_id from knowledge.entities e
                         join knowledge.live_passages c on c.id=e.evidence where e.id=%s""",
                (entity,),
            ).fetchone()
        )
        # Archived pre-cutover edges remain available until the projection has been enabled.
        if not graph.enabled():
            return db.execute(
                """select e.kind,e.confirmed,n.id,n.name,e.evidence from knowledge.edges e
                 join knowledge.entities n on n.id=case when e.source_id=%s then e.target_id else e.source_id end
                 where %s in(e.source_id,e.target_id) order by e.id limit 50""",
                (entity, entity),
            ).fetchall()
        result = graph.window(
            db,
            [source["document_id"]],
            anchors=[source["evidence"]],
            seeds=[entity],
            uncertain=True,
        )
        neighbors = {}
        for fact in result["relationships"]:
            for end, other in (("a", "b"), ("b", "a")):
                mention = fact.get(end + "m")
                if not mention or mention == str(entity):
                    continue
                direct = fact.get(other + "m") == str(entity)
                if not direct and fact["chunk"] != str(source["evidence"]):
                    continue
                priority = (direct, fact["confirmed"], fact["kind"] != "co_mentioned")
                if mention in neighbors and neighbors[mention][0] >= priority:
                    continue
                neighbors[mention] = (
                    priority,
                    {
                        "id": mention,
                        "name": fact[end + "l"],
                        "kind": fact["kind"] if direct else "co_mentioned",
                        "confirmed": bool(direct and fact["confirmed"]),
                        "evidence": fact["chunk"],
                    },
                )
        return [row for _, row in neighbors.values()][:50]


@router.get("/ingest/graph")
def explore_graph(
    document_id: UUID,
    request: Request,
    seed: UUID | None = None,
    depth: int = Query(2, ge=1, le=3),
    relation: str | None = Query(None, max_length=100),
    uncertain: bool = False,
):
    with unit(request) as (db, _):
        one(
            db.execute(
                "select id from knowledge.documents where id=%s", (document_id,)
            ).fetchone()
        )
        anchors = []
        if seed:
            anchors = [
                r["id"]
                for r in db.execute(
                    """select distinct c.id from knowledge.live_passages c
                join knowledge.entities e on e.evidence=c.id left join assets.mentions m on m.entity_id=e.id
                where c.document_id=%s and (e.id=%s or m.asset_id=%s) limit 16""",
                    (document_id, seed, seed),
                )
            ]
        return graph.window(
            db,
            [document_id],
            anchors=anchors,
            seeds=[seed] if seed else [],
            depth=depth,
            relation=relation,
            uncertain=uncertain,
        )


class Review(BaseModel):
    chunk_id: UUID
    fact_id: UUID
    decision: Literal["accepted", "rejected"]


@router.put("/ingest/graph/review")
def review_graph(data: Review, request: Request):
    with unit(request) as (db, _):
        row = one(
            db.execute(
                "select document_id from knowledge.live_passages where id=%s",
                (data.chunk_id,),
            ).fetchone()
        )
        if not db.execute(
            "select access.allowed('account.manage') or access.allowed('organization.manage') as ok"
        ).fetchone()["ok"]:
            raise HTTPException(403, "Graph review denied")
        view = graph.window(
            db,
            [row["document_id"]],
            anchors=[data.chunk_id],
            uncertain=True,
            limit=1,
            focus_fact=data.fact_id,
        )
        one(
            next(
                (
                    f
                    for f in view["relationships"]
                    if f["chunk"] == str(data.chunk_id) and f["id"] == str(data.fact_id)
                ),
                None,
            )
        )
        db.execute(
            "select graph.review(%s,%s,%s)",
            (data.chunk_id, data.fact_id, data.decision),
        )
        return {"decision": data.decision}


class AssetAssignment(BaseModel):
    site_key: str = Field(pattern=r"^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$")
    asset_key: str = Field(pattern=r"^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$")


@router.get("/ingest/versions/{version}/identifiers")
def identifiers(
    version: UUID,
    request: Request,
    after: UUID | None = None,
    limit: int = Query(50, ge=1, le=200),
):
    with unit(request) as (db, _):
        return db.execute(
            """select n.id as entity_id,n.name,c.id as chunk_id,c.generation,c.page,m.asset_id
               from knowledge.live_passages c join knowledge.entities n on n.evidence=c.id
               left join assets.mentions m on m.entity_id=n.id
               where c.version_id=%s and n.kind='identifier' and (%s::uuid is null or n.id>%s)
               order by n.id limit %s""",
            (version, after, after, limit),
        ).fetchall()


@router.put("/ingest/entities/{entity}/asset")
def resolve_asset(entity: UUID, data: AssetAssignment, request: Request):
    with unit(request) as (db, _):
        return db.execute(
            "select assets.resolve_mention(%s,%s,%s) as asset_id",
            (entity, data.site_key, data.asset_key),
        ).fetchone()


class CollectionChange(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=240)
    description: str | None = Field(default=None, max_length=2048)
    visibility: Literal["private", "workspace"] | None = None
    archived: bool | None = None


@router.patch("/ingest/collections/{cid}")
def update_collection(cid: UUID, data: CollectionChange, request: Request):
    with unit(request) as (db, _):
        db.execute(
            "select knowledge.change_collection(%s,%s,%s,%s,%s)",
            (cid, data.name, data.description, data.visibility, data.archived),
        )
        return {"updated": True}


@router.get("/ingest/collections/{cid}/access")
def collection_grants(cid: UUID, request: Request):
    with unit(request) as (db, _):
        one(
            db.execute(
                "select id from knowledge.collections where id=%s and knowledge.collection_access(id,true)",
                (cid,),
            ).fetchone()
        )
        return db.execute(
            "select principal_id,org_role from knowledge.grants where collection_id=%s",
            (cid,),
        ).fetchall()


@router.get("/ingest/jobs/{job}")
def job_details(job: UUID, request: Request):
    with unit(request) as (db, _):
        return one(
            db.execute(
                "select id,version_id,operation,state,stage,attempts,error_code,updated_at from knowledge.jobs where id=%s",
                (job,),
            ).fetchone()
        )


@router.post("/ingest/jobs/{job}/cancel")
def cancel(job: UUID, request: Request):
    with unit(request) as (db, _):
        if not db.execute("select knowledge.cancel_job(%s) as ok", (job,)).fetchone()[
            "ok"
        ]:
            raise HTTPException(409, "Job cannot be cancelled")
        return {"state": "cancelled"}
