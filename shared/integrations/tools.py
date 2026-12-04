"""Small, typed dispatcher for the governed Axios read catalog."""

from typing import Literal
from uuid import UUID

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from shared.knowledge import graph
from shared.knowledge.repository import list_docs, search
from .metadata_contract import Kind, MetadataQuery

ToolName = Literal["search", "documents", "knowledge_graph", "assets", "metadata_search", "metadata_lineage", "metadata_quality"]


class Args(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Search(Args):
    query: str = Field(min_length=2, max_length=400)
    limit: int = Field(default=5, ge=1, le=10)


class Documents(Args):
    limit: int = Field(default=10, ge=1, le=30)


class KnowledgeGraph(Args):
    document_id: UUID


class Assets(Args):
    limit: int = Field(default=10, ge=1, le=30)


class MetadataSearch(Args):
    query: str = Field(min_length=1, max_length=160)
    kind: Kind = "table"


class MetadataLineage(Args):
    id: UUID
    kind: Literal["table", "pipeline", "dashboard"] = "table"


class MetadataQuality(Args):
    id: UUID


TOOLS = {
    "search": ("Search authorized active evidence", "search", "query.run", Search),
    "documents": ("List readable documents", "documents", "workspace.read", Documents),
    "knowledge_graph": (
        "Inspect authorized document graph",
        "documents",
        "workspace.read",
        KnowledgeGraph,
    ),
    "assets": (
        "List reviewed canonical assets",
        "maintenance",
        "operations.read",
        Assets,
    ),
    "metadata_search": ("Find authorized OpenMetadata resources", "data-intelligence", "workspace.read", MetadataSearch),
    "metadata_lineage": ("Read lineage for an authorized metadata resource", "data-intelligence", "workspace.read", MetadataLineage),
    "metadata_quality": ("Read authorized table profiles and quality checks", "data-intelligence", "workspace.read", MetadataQuality),
}
METADATA_OPERATIONS = {"metadata_search": "search", "metadata_lineage": "lineage", "metadata_quality": "quality"}


def metadata_query(name, values):
    return MetadataQuery(operation=METADATA_OPERATIONS[name], **arguments(name, values).model_dump())


def allowed(ctx):
    return [
        name
        for name, (_, app, permission, _) in TOOLS.items()
        if app in ctx["applications"] and permission in ctx["permissions"]
    ]


def catalog(ctx):
    return [
        {
            "name": name,
            "description": TOOLS[name][0],
            "inputSchema": TOOLS[name][3].model_json_schema(),
        }
        for name in allowed(ctx)
    ]


def arguments(name, fields):
    try:
        return TOOLS[name][3].model_validate(fields)
    except (KeyError, ValidationError):
        raise HTTPException(422, "Invalid tool or tool arguments") from None


def invoke(db, ctx, name, fields):
    if name not in allowed(ctx):
        raise HTTPException(403, "Tool access denied")
    args = arguments(name, fields)
    if name == "search":
        hits = search(db, args.query, "HYBRID", args.limit)
        return {
            "items": [
                {
                    key: row.get(key)
                    for key in (
                        "chunk_id",
                        "document_id",
                        "document_name",
                        "version_id",
                        "page_number",
                        "section_path",
                        "source_ref",
                    )
                }
                | {"content": row.get("content", "")[:1200]}
                for row in hits
            ]
        }
    if name == "documents":
        return {"items": list_docs(db, limit=args.limit)}
    if name == "assets":
        return {
            "items": db.execute(
                "select id,site_key,asset_key from assets.registry order by site_key,asset_key limit %s",
                (args.limit,),
            ).fetchall()
        }
    if not db.execute(
        "select 1 from knowledge.documents where id=%s", (args.document_id,)
    ).fetchone():
        raise HTTPException(404, "Document unavailable")
    data = graph.window(db, [args.document_id], depth=1)
    return {
        "nodes": data["nodes"][:25],
        "relationships": data["relationships"][:25],
        "truncated": data.get("truncated", False)
        or len(data["nodes"]) > 25
        or len(data["relationships"]) > 25,
    }
