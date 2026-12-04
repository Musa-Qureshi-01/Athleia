"""Select the live PostgreSQL evidence window before dispatching to the private graph service."""

import os
from uuid import UUID
import httpx
import structlog
from fastapi import HTTPException
from shared.service_boundary import service_key
from shared.telemetry import outbound, span

log = structlog.get_logger("axios.graph.gateway")


def support_ids(hits):
    return {
        UUID(k)
        for hit in hits
        for entry in hit.get("provenance", [])
        for k in entry.get("evidence", [])
    }


def enabled():
    return os.getenv("AXIOS_GRAPH_ENABLED", "").lower() in {"1", "true"}


def dispatch(payload):
    key = service_key("knowledge")
    if not enabled() or len(key) < 32:
        raise HTTPException(503, "Knowledge graph unavailable")
    try:
        with span("graph.traversal"), httpx.Client(
            timeout=httpx.Timeout(2, connect=0.5), trust_env=False
        ) as client:
            reply = client.post(
                os.getenv("SERVICE_URL_KNOWLEDGE", "http://127.0.0.1:8005").rstrip("/")
                + "/internal/graph/window",
                headers=outbound({"x-axios-service": key}),
                json=payload,
            )
            reply.raise_for_status()
            return reply.json()
    except (httpx.HTTPError, ValueError) as exc:
        log.warning(
            "graph_dispatch_failed",
            error=type(exc).__name__,
            upstream_status=(
                exc.response.status_code if isinstance(exc, httpx.HTTPStatusError) else None
            ),
        )
        raise HTTPException(503, "Knowledge graph unavailable") from None


def window(
    db,
    documents,
    *,
    anchors=(),
    seeds=(),
    depth=2,
    relation=None,
    uncertain=False,
    limit=100,
    filters=None,
    focus_fact=None
):
    from .retrieval import checked_evidence, constraints

    params = {"docs": list(documents), "anchors": list(anchors)}
    visible = db.execute(
        """with anchor_assets as (
        select m.asset_id from assets.mentions m join knowledge.entities e on e.id=m.entity_id where e.evidence=any(%(anchors)s::uuid[])
      ), related as (select distinct e.evidence from assets.mentions m join knowledge.entities e on e.id=m.entity_id
                       where m.asset_id in(select asset_id from anchor_assets))
      select c.id,c.document_id,c.document_name,c.version_id,c.generation,c.page,c.start_offset,left(c.content,1000) as excerpt,c.source_ref
      from knowledge.live_passages c where (c.document_id=any(%(docs)s::uuid[]) or c.id in(select evidence from related))"""
        + constraints(filters or {}, params)
        + """
      order by (c.id=any(%(anchors)s::uuid[])) desc,(c.id in(select evidence from related)) desc,c.document_id,c.ordinal limit 129""",
        params,
    ).fetchall()
    if not visible:
        return {"nodes": [], "relationships": [], "sources": {}, "truncated": False}
    ids = [r["id"] for r in visible[:128]]
    scope = db.execute(
        "select tenancy.selected() as tenant,knowledge.space() as workspace"
    ).fetchone()
    decisions = db.execute(
        "select chunk_id,fact_id,decision from graph.reviews where chunk_id=any(%s::uuid[]) order by reviewed_at desc limit 1501",
        (ids,),
    ).fetchall()
    # Deny the window if a review would be dropped; a missing rejection must never be treated as approval.
    if len(decisions) > 1500:
        raise HTTPException(422, "Narrow the graph evidence window")
    result = dispatch(
        {
            **{k: str(v) for k, v in scope.items()},
            "chunks": list(map(str, ids)),
            "focus_fact": str(focus_fact) if focus_fact else None,
            "decisions": {
                str(r["chunk_id"]) + "/" + str(r["fact_id"]): r["decision"]
                for r in decisions
                if r["fact_id"] != focus_fact
            },
            "seeds": list(map(str, seeds)),
            "depth": depth,
            "relation": relation,
            "include_uncertain": uncertain,
            "limit": limit,
        }
    )
    evidence = {str(r["id"]): r for r in visible[:128]}
    proofs = {k for f in result["relationships"] for k in f["proof"]}
    if not proofs.issubset(evidence):
        raise HTTPException(503, "Invalid graph evidence")
    checked_evidence(db, [UUID(k) for k in proofs])
    result["sources"] = {k: evidence[k] for k in proofs}
    result["truncated"] = result["truncated"] or len(visible) > 128
    return result


def ranked_evidence(db, anchors, filters):
    from .retrieval import live_rows

    head = anchors[:3]
    ids = [r["chunk_id"] for r in head]
    seeds = db.execute(
        """select distinct coalesce(m.asset_id,e.id) as id from knowledge.entities e
                         left join assets.mentions m on m.entity_id=e.id where e.evidence=any(%s::uuid[]) limit 32""",
        (ids,),
    ).fetchall()
    result = window(
        db,
        [r["document_id"] for r in head],
        anchors=ids,
        seeds=ids + [r["id"] for r in seeds],
        filters=filters,
        limit=100,
    )
    counts = {}
    for fact in result["relationships"]:
        for k in fact["proof"]:
            counts[k] = counts.get(k, 0) + 1
    order = sorted(counts, key=lambda k: (-counts[k], k))
    by_id = {
        str(r["chunk_id"]): r for r in live_rows(db, [UUID(k) for k in order], filters)
    }
    return [
        {
            **by_id[k],
            "graph_support": list(result["sources"]),
            "strength": counts[k],
            "exact": False,
            "title_match": False,
        }
        for k in order
        if k in by_id
    ]
