"""Rank only live, RLS-visible evidence from the Task 05 index."""

from collections import OrderedDict, defaultdict
from contextlib import contextmanager, nullcontext
from hashlib import sha256
from difflib import get_close_matches
import structlog
import math
import psycopg
import os
import re
import threading
import time
from uuid import uuid4

from fastapi import HTTPException
from .embeddings import Embeddings

try:
    from opentelemetry import trace

    tracer = trace.get_tracer("axios.retrieval")
except ImportError:
    tracer = None

log = structlog.get_logger("axios.retrieval")
STOP = set(
    "a an and are as at be by can compare do does find for from give how i in is it me of on or please should show the their to versus what when where which with would".split()
)
ALIASES = {
    "sop": "standard operating procedure",
    "pid": "piping instrumentation diagram",
    "ppe": "personal protective equipment",
    "vfd": "variable frequency drive",
    "dp": "differential pressure",
    "maintainance": "maintenance",
    "presure": "pressure",
    "temprature": "temperature",
    "colour": "color",
}
TAG = re.compile(r"\b[A-Za-z]{1,12}[-_/]\d[A-Za-z0-9]*(?:[-_/][A-Za-z0-9]+)*\b")
VOCABULARY = "pressure maintenance transmitter temperature vibration conveyor calibration bearing lubrication discharge inspection procurement conductivity circuit refrigerant instrumentation".split()
WORD = re.compile(r"[^\W_]+", re.UNICODE)
LIVE = " FROM knowledge.live_passages c "
FIELDS = """c.id as chunk_id,c.version_id,c.generation,c.parent_chunk_id,c.source_ref,c.page as page_number,c.section as section_path,
 c.ordinal,c.start_offset,left(c.content,8192) as content,c.document_id,c.document_name,c.model_id"""
SLOTS = threading.BoundedSemaphore(
    max(1, min(32, int(os.getenv("AXIOS_SEARCH_CONCURRENCY", "6"))))
)
VECTOR_CACHE = OrderedDict()
CACHE_LOCK = threading.Lock()


def understand(query):
    clean = " ".join(query.split())
    normalized = re.sub(r"\bP\s*&\s*ID\b", "pid", clean, flags=re.I)
    normalized = re.sub(
        r"\b([a-z]{1,5})\s*[-–]\s*(\d+[a-z]?)\b", r"\1-\2", normalized, flags=re.I
    )
    normalized = re.sub(
        r"\b(PT|TT|FT|VLV|TK|P|HEX)[ ]?(\d{2,}[A-Z]?)\b",
        r"\1-\2",
        normalized,
        flags=re.I,
    )
    tags = list(dict.fromkeys(t.upper() for t in TAG.findall(normalized)))[:8]
    words = [w.lower() for w in WORD.findall(normalized) if w.lower() not in STOP][:32]
    terms = list(
        dict.fromkeys(
            w for term in words for w in [term, *ALIASES.get(term, "").split()]
        )
    )[:48]
    for word in words:
        if 5 <= len(word) <= 24 and word.isalpha() and word not in VOCABULARY:
            terms.extend(get_close_matches(word, VOCABULARY, n=1, cutoff=0.86))
    terms = list(dict.fromkeys(terms))[:48]
    intent = (
        "comparison"
        if len(tags) > 1 or re.search(r"\b(compare|versus|between|both)\b", clean, re.I)
        else (
            "identifier"
            if tags
            else (
                "discovery"
                if re.search(r"\b(find|manual|document|specification)\b", clean, re.I)
                else "keyword"
                if len(words) <= 2
                else "question"
            )
        )
    )
    return {
        "text": clean,
        "normalized": normalized,
        "tags": tags,
        "terms": terms,
        "intent": intent,
    }


def plan(q, mode):
    branches = [q]
    if q["intent"] == "comparison":
        pieces = (
            q["tags"][:2]
            if len(q["tags"]) > 1
            else re.split(
                r"\s+(?:and|versus|vs\.?)\s+", q["normalized"], maxsplit=1, flags=re.I
            )
        )
        if len(pieces) > 1:
            branches.extend(understand(x) for x in pieces)
    return branches[:1] if mode == "EXACT" else branches


def query_vectors(scope, model, texts):
    result = []
    missing = []
    keys = [(*scope, model.model_id, sha256(q.encode()).digest()) for q in texts]
    with CACHE_LOCK:
        for i, key in enumerate(keys):
            cached = VECTOR_CACHE.get(key)
            if cached and cached[0] > time.monotonic():
                VECTOR_CACHE.move_to_end(key)
                result.append(cached[1])
            else:
                result.append(None)
                missing.append(i)
    if missing:
        values = model.batch([texts[i] for i in missing])
        with CACHE_LOCK:
            for i, value in zip(missing, values, strict=True):
                result[i] = value
                VECTOR_CACHE[keys[i]] = (time.monotonic() + 120, value)
            while len(VECTOR_CACHE) > 256:
                VECTOR_CACHE.popitem(last=False)
    return result


def constraints(filters, params):
    sql = ""
    for key, column in (
        ("document_id", "c.document_id"),
        ("collection_id", "c.collection_id"),
        ("page", "c.page"),
    ):
        if filters.get(key) is not None:
            sql += f" AND {column}=%({key})s"
            params[key] = filters[key]
    if filters.get("format"):
        sql += " AND EXISTS(SELECT FROM knowledge.versions v WHERE v.id=c.version_id AND lower(split_part(v.filename,'.',-1))=%(format)s)"
        params["format"] = filters["format"].lstrip(".").lower()
    return sql


def candidates(db, q, channel, model, vector, depth, filters, minimum):
    p = {
        "tags": q["tags"],
        "ts": " OR ".join(q["terms"]),
        "phrase": q["normalized"].lower(),
        "depth": depth,
        "minimum": minimum,
    }
    where = LIVE + " WHERE true" + constraints(filters, p)
    exact = "(c.identifiers && %(tags)s::text[])"
    title = "(strpos(lower(c.document_name),%(phrase)s)>0)"
    ts = "websearch_to_tsquery('simple',%(ts)s)"
    if q["tags"] and (q["intent"] == "identifier" or channel == "EXACT"):
        where += " AND " + exact
    if channel == "DENSE":
        p.update(model=model, vector=vector)
        rank = "knowledge.cosine(c.embedding,%(vector)s::real[])"
        where += " AND c.model_id=%(model)s"
        # Hash vectors can collide. Require independent lexical support for the compatibility encoder.
        if model == "axios-hash-v1":
            where += f" AND ({exact} OR {title} OR c.search_vector @@ {ts})"
        where += f" AND ({rank}>=%(minimum)s OR {exact})"
    elif channel == "EXACT":
        matched = "strpos(lower(c.content),%(phrase)s)>0"
        where += f" AND ({matched} OR {title} OR {exact})"
        rank = f"({exact})::int*3+({title})::int+({matched})::int"
    else:
        meta = "to_tsvector('simple',c.document_name||' '||c.section)"
        where += (
            f" AND ({exact} OR {title} OR c.search_vector @@ {ts} OR {meta} @@ {ts})"
        )
        rank = f"({exact})::int*3+({title})::int+ts_rank_cd(c.search_vector,{ts})+0.6*ts_rank_cd({meta},{ts})"
    return db.execute(
        f"SELECT {FIELDS},{rank} as strength,{exact} as exact,{title} as title_match "
        + where
        + " ORDER BY strength DESC,c.id LIMIT %(depth)s",
        p,
    ).fetchall()


def live_rows(db, ids, filters=None):
    if not ids:
        return []
    params = {"ids": list(ids)}
    return db.execute(
        "SELECT "
        + FIELDS
        + ",v.filename,v.ordinal as version_number,v.media_type "
        + LIVE
        + " JOIN knowledge.versions v ON v.id=c.version_id WHERE c.id=ANY(%(ids)s::uuid[])"
        + constraints(filters or {}, params),
        params,
    ).fetchall()


def checked_evidence(db, ids):
    rows = {r["chunk_id"]: r for r in live_rows(db, ids)}
    if any(cid not in rows for cid in ids):
        raise HTTPException(409, "Source access or active revision changed")
    return [rows[cid] for cid in ids]


def assemble(db, ranked, filters, limit, suggestions):
    selected = ranked[:limit]
    seeds = {r["chunk_id"]: r for r in selected}
    rows = live_rows(db, seeds, filters)
    by_id = {r["chunk_id"]: r for r in rows}
    if not rows:
        return []
    if suggestions:
        return [
            {**r, **by_id[r["chunk_id"]]} for r in selected if r["chunk_id"] in by_id
        ]
    params = {"ids": list(by_id)}
    # One bounded lateral lookup per live seed. The parent has the same version/generation FK.
    neighbors = db.execute(
        """SELECT seed.id AS owner,n.* FROM knowledge.chunks seed
      CROSS JOIN LATERAL (SELECT """
        + FIELDS
        + LIVE
        + " WHERE c.version_id=seed.version_id"
        + constraints(filters, params)
        + """
        AND c.generation=seed.generation AND c.id<>seed.id
        AND (c.id=seed.parent_chunk_id OR c.parent_chunk_id=seed.id OR (c.ordinal BETWEEN seed.ordinal-1 AND seed.ordinal+1
          AND c.page=seed.page AND c.section=seed.section))
        ORDER BY (c.id=seed.parent_chunk_id) DESC NULLS LAST,(c.parent_chunk_id=seed.id) DESC NULLS LAST,abs(c.ordinal-seed.ordinal),c.ordinal LIMIT 2) n
        WHERE seed.id=ANY(%(ids)s::uuid[])""",
        params,
    ).fetchall()
    contexts = defaultdict(list)
    for n in neighbors:
        owner = n.pop("owner")
        contexts[owner].append(
            {
                k: n[k]
                for k in (
                    "chunk_id",
                    "version_id",
                    "generation",
                    "page_number",
                    "section_path",
                    "start_offset",
                    "content",
                )
            }
        )
    result = []
    for r in selected:
        cid = r["chunk_id"]
        if cid in by_id:
            result.append(
                {
                    **r,
                    **by_id[cid],
                    "context": contexts[cid],
                    "end_offset": r["start_offset"] + len(r["content"]),
                }
            )
    return result


def retrieve(
    db, query, mode="HYBRID", limit=10, filters=None, rerank=None, *, suggestions=False
):
    if not SLOTS.acquire(timeout=0.12):
        raise HTTPException(
            429, "Search capacity reached", headers={"Retry-After": "1"}
        )
    try:
        with (
            tracer.start_as_current_span("axios.search") if tracer else nullcontext()
        ) as span:
            result = _retrieve(
                db, query, mode, limit, filters or {}, rerank, suggestions
            )
            if span:
                span.set_attribute("axios.retrieval.id", result["trace"]["id"])
                span.set_attribute("axios.retrieval.mode", mode)
                span.set_attribute("axios.retrieval.returned", result["total_results"])
            return result
    except psycopg.errors.QueryCanceled:
        raise HTTPException(503, "Search timed out") from None
    finally:
        SLOTS.release()


def _retrieve(db, query, mode, limit, filters, rerank, suggestions):
    started = time.monotonic()
    deadline = started + 8
    statement_ms = None

    def bound_query():
        nonlocal statement_ms
        remaining = deadline - time.monotonic()
        if remaining < 0.05:
            raise HTTPException(503, "Search timed out")
        next_timeout = int(min(2500, remaining * 1000))
        if next_timeout != statement_ms:
            db.execute("select set_config('statement_timeout',%s,true)", (str(next_timeout),))
            statement_ms = next_timeout

    timings = {}
    degraded = []
    trace_id = str(uuid4())

    @contextmanager
    def stage(name):
        before = time.monotonic()
        with (
            tracer.start_as_current_span("axios.search." + name)
            if tracer
            else nullcontext()
        ):
            yield
        timings[name] = round((time.monotonic() - before) * 1000, 2)

    with stage("understanding"):
        q = understand(query)
        if not q["text"]:
            raise HTTPException(422, "Enter a search term")
    with stage("planning"):
        branches = plan(q, mode)
        depth = min(80, max(limit, int(os.getenv("AXIOS_SEARCH_CANDIDATES", "24"))))
        k = max(1, min(200, int(os.getenv("AXIOS_SEARCH_RRF_K", "60"))))
        minimum = max(-1, min(1, float(os.getenv("AXIOS_SEARCH_MIN_COSINE", "0.28"))))
    with stage("authorization"):
        scope = db.execute(
            "select identity.actor() as actor,tenancy.selected() as tenant,knowledge.space() as space"
        ).fetchone()
        if not all(scope.values()):
            raise HTTPException(403, "Workspace access denied")
        bound_query()
    rankings = []
    model_id = None
    with stage("retrieval"):
        vectors = None
        if mode in ("HYBRID", "DENSE") and q["terms"]:
            try:
                encoder = Embeddings(timeout=1.75)
                model_id = encoder.model_id
                vectors = query_vectors(
                    tuple(scope.values()), encoder, [b["normalized"] for b in branches]
                )
            except Exception:
                if mode == "DENSE":
                    raise HTTPException(503, "Semantic retrieval unavailable") from None
                degraded.append("dense_unavailable")
        for i, b in enumerate(branches):
            if not b["terms"] and mode != "EXACT":
                continue
            if mode != "DENSE":
                channel = "EXACT" if mode == "EXACT" else "SPARSE"
                bound_query()
                rankings.append(
                    (
                        channel,
                        i,
                        candidates(db, b, channel, None, None, depth, filters, minimum),
                    )
                )
            if vectors is not None:
                bound_query()
                rankings.append(
                    (
                        "DENSE",
                        i,
                        candidates(
                            db,
                            b,
                            "DENSE",
                            model_id,
                            vectors[i],
                            depth,
                            filters,
                            minimum,
                        ),
                    )
                )
    from . import graph as knowledge_graph

    if mode == "HYBRID" and not suggestions and rankings and knowledge_graph.enabled():
        first = next((rows for _, _, rows in rankings if rows), [])
        if first:
            try:
                with db.transaction():
                    graph_rows = knowledge_graph.ranked_evidence(db, first, filters)
                rankings.append(("GRAPH", 0, graph_rows))
            except (HTTPException, psycopg.Error):
                degraded.append("graph_unavailable")
    with stage("fusion"):
        pool = {}
        for channel, i, rows in rankings:
            for rank, item in enumerate(rows, 1):
                cid = item["chunk_id"]
                r = pool.setdefault(
                    cid,
                    {
                        **item,
                        "rank": 0.0,
                        "cosine": 0.0,
                        "score": 0.0,
                        "provenance": [],
                    },
                )
                r["score"] += 1 / (k + rank)
                r["rank" if channel != "DENSE" else "cosine"] = max(
                    r["rank" if channel != "DENSE" else "cosine"],
                    float(item["strength"]),
                )
                provenance = {"channel": channel, "branch": i, "rank": rank}
                if channel == "GRAPH":
                    provenance["evidence"] = item["graph_support"]
                r["provenance"].append(provenance)
        floor = float(os.getenv("AXIOS_SEARCH_MIN_RRF_SCORE", "0"))
        ranked = sorted(
            (r for r in pool.values() if r["score"] >= floor),
            key=lambda r: (-r["score"], r["chunk_id"]),
        )
    rank_model = None
    with stage("reranking"):
        directory = os.getenv("AXIOS_RERANK_MODEL_DIR")
        enabled = (
            rerank
            if rerank is not None
            else os.getenv("AXIOS_SEARCH_RERANK", "off") == "on"
        )
        if (
            enabled
            and directory
            and ranked
            and mode != "EXACT"
            and deadline - time.monotonic() < 4.25
        ):
            degraded.append("reranker_budget")
        elif enabled and directory and ranked and mode != "EXACT":
            try:
                from .local_models import local_model

                scorer = local_model(directory, "rank")
                head = ranked[: min(depth, 16)]
                scores = scorer.rank(
                    q["text"],
                    [
                        r["document_name"]
                        + " "
                        + r["section_path"]
                        + " "
                        + r["content"]
                        for r in head
                    ],
                )
                for r, score in zip(head, scores, strict=True):
                    r["rerank_logit"] = score
                ranked = (
                    sorted(
                        head,
                        key=lambda r: (-r["rerank_logit"], -r["score"], r["chunk_id"]),
                    )
                    + ranked[len(head) :]
                )
                rank_model = scorer.id
            except Exception:
                degraded.append("reranker_unavailable")
        elif enabled and not directory and mode != "EXACT":
            degraded.append("reranker_unavailable")
        if q["intent"] == "comparison":
            seen = set()
            first = []
            rest = []
            for r in ranked:
                (rest if r["document_id"] in seen else first).append(r)
                seen.add(r["document_id"])
            ranked = first + rest
    with stage("assembly"):
        bound_query()
        items = assemble(db, ranked, filters, limit, suggestions)
        documents = {}
        for pos, r in enumerate(items, 1):
            r["rank_position"] = pos
            r["rrf_score"] = r["score"]
            if rank_model:
                r["score"] = 1 / (
                    1 + math.exp(-max(-40, min(40, r.get("rerank_logit", -40))))
                )
        # Aggregate the authorized candidate window, including documents beyond the passage page.
        aggregate = []
        if ranked and not suggestions:
            params = {"ids": [r["chunk_id"] for r in ranked]}
            live = {
                r["id"]
                for r in db.execute(
                    "SELECT c.id"
                    + LIVE
                    + " WHERE c.id=ANY(%(ids)s::uuid[])"
                    + constraints(filters, params),
                    params,
                )
            }
            items = [r for r in items if r["chunk_id"] in live]
            aggregate = [r for r in ranked if r["chunk_id"] in live]
        for pos, r in enumerate(aggregate, 1):
            d = documents.setdefault(
                r["document_id"],
                {
                    "document_id": r["document_id"],
                    "version_id": r["version_id"],
                    "title": r["document_name"],
                    "score": 0,
                    "passages": 0,
                },
            )
            if d["passages"] < 3:
                d["score"] += 1 / (k + pos)
            d["passages"] += 1
        docs = sorted(documents.values(), key=lambda d: -d["score"])[:limit]
    support = knowledge_graph.support_ids(items)
    if support:
        checked_evidence(db, support)
    elapsed = round((time.monotonic() - started) * 1000, 2)
    log.info(
        "retrieval_complete",
        **{
            "retrieval_id": trace_id,
            "intent": q["intent"],
            "mode": mode,
            "returned": len(items),
            "duration_ms": elapsed,
            "stages_ms": timings,
            "degraded": degraded,
        },
    )
    return {
        "query": query,
        "search_type": mode,
        "execution_time_ms": elapsed,
        "total_results": len(items),
        "results": items,
        "documents": docs,
        "status": (
            "insufficient_evidence"
            if not items
            else (
                "ambiguous"
                if len(docs) > 1 and len(q["terms"]) == 1 and not q["tags"]
                else "matched"
            )
        ),
        "trace": {
            "id": trace_id,
            "intent": q["intent"],
            "branches": len(branches),
            "plan": [
                {"branch": i, "terms": b["terms"], "identifiers": b["tags"]}
                for i, b in enumerate(branches)
            ],
            "stages_ms": timings,
            "embedding_model": model_id,
            "rerank_model": rank_model,
            "degraded": degraded,
        },
    }
