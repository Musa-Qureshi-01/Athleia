from uuid import UUID

from neo4j.exceptions import Neo4jError, DriverError
import networkx as nx
import structlog
from fastapi import APIRouter, HTTPException
from graphify.cluster import cluster
from pydantic import BaseModel, Field
from .store import read

router = APIRouter()
log = structlog.get_logger("axios.graph.service")


class Window(BaseModel):
    tenant: UUID
    workspace: UUID
    chunks: list[UUID] = Field(max_length=128)
    decisions: dict[str, str] = Field(default_factory=dict, max_length=1500)
    seeds: list[UUID] = Field(default_factory=list, max_length=128)
    depth: int = Field(default=2, ge=1, le=3)
    include_uncertain: bool = False
    focus_fact: UUID | None = None
    relation: str | None = Field(default=None, max_length=100)
    limit: int = Field(default=100, ge=1, le=400)


@router.post("/internal/graph/window")
def window(data: Window):
    try:
        candidates = read(
            f"{data.tenant}/{data.workspace}",
            [str(c) for c in data.chunks],
            str(data.focus_fact) if data.focus_fact else None,
        )
    except (OSError, KeyError, Neo4jError, DriverError) as exc:
        log.warning(
            "graph_read_failed", error=type(exc).__name__, neo4j_code=getattr(exc, "code", None)
        )
        raise HTTPException(503, "Graph unavailable") from exc
    allowed = []
    for f in candidates[:1500]:
        if data.focus_fact and f["id"] != str(data.focus_fact):
            continue
        decision = data.decisions.get(f["chunk"] + "/" + f["id"])
        if decision == "rejected" or (data.relation and f["kind"] != data.relation):
            continue
        f["confirmed"] = decision == "accepted" or bool(f["verified"])
        if f["uncertain"] and not (data.include_uncertain or f["confirmed"]):
            continue
        allowed.append({k: v for k, v in f.items() if k not in ("key", "scope")})
    frontier = {str(x) for x in data.seeds}
    found = []
    if frontier:
        visited = set()
        for _ in range(data.depth):
            layer = [
                f
                for f in allowed
                if f["id"] not in visited
                and frontier.intersection((f["a"], f["b"], f.get("am"), f.get("bm")))
            ]
            found.extend(layer)
            visited.update(f["id"] for f in layer)
            frontier = {v for f in layer for v in (f["a"], f["b"])}
            if not frontier or len(found) >= data.limit:
                break
    else:
        found = allowed
    edges = found[: data.limit]
    graph = nx.Graph()
    for f in edges:
        graph.add_node(f["a"], label=f["al"])
        graph.add_node(f["b"], label=f["bl"])
        graph.add_edge(f["a"], f["b"])
    communities = {
        member: i
        for i, members in (cluster(graph) if graph else {}).items()
        for member in members
    }
    return {
        "nodes": [
            {"id": k, "label": v["label"], "community": communities.get(k)}
            for k, v in graph.nodes(data=True)
        ],
        "relationships": edges,
        "truncated": len(candidates) > 1500 or len(found) > data.limit,
    }
