"""Exercise the public search contract using uploaded, worker-published generations."""

from concurrent.futures import ThreadPoolExecutor
import json
import math
import os
from pathlib import Path
import statistics
import threading
import time
from uuid import uuid4

import httpx
import pytest

from shared.knowledge import retrieval, worker
from test_knowledge_flow import library, upload

ROOT = Path(__file__).resolve().parents[2]
DATA = json.loads((ROOT / "tests/retrieval/judgments.json").read_text(encoding="utf8"))


def search(client, query, mode="HYBRID", user="owner", **other):
    return client.post(
        "retrieve/search",
        json={"query": query, "search_type": mode, **other},
        headers={"fixture-user": user},
    )


def test_live_evidence_and_cache(library, accounts, monkeypatch):
    c, dsn = library
    receipt = upload(
        c,
        b"R-893 has a maximum flow of 15 litres.\n\nInspect its casing every week.\fAn unrelated record.",
        filename="reactor.txt",
    )
    assert worker.run_one(dsn)
    did = receipt["document_id"]
    f = {"document_id": did}

    def find(user="owner"):
        res = search(c, "R-893", user=user, filters=f)
        assert res.is_success, res.text
        return res.json()["data"]

    result = find()
    row = result["results"][0]
    assert row["context"][0]["content"] == "Inspect its casing every week."
    assert row["end_offset"] - row["start_offset"] == len(row["content"])
    assert set(row["provenance"][0]) == {"channel", "rank", "branch"}
    assert len(result["trace"]["stages_ms"]) == 7
    assert (
        search(c, "R-893", "EXACT", filters={**f, "page": 2}).json()["data"]["results"]
        == []
    )
    assert (
        search(c, "R-893", "SPARSE", filters={**f, "format": "pdf"}).json()["data"][
            "results"
        ]
        == []
    )
    assert not find("other")["documents"] and not find("personal")["results"]
    grant = {
        "document_id": did,
        "principal_id": str(accounts["member"][1]),
        "enabled": True,
    }
    assert c.put("ingest/access", json=grant).is_success
    assert find("member")["results"]
    assert c.put("ingest/access", json={**grant, "enabled": False}).is_success
    assert not find("member")["results"]
    assert (
        c.post(
            "retrieve/suggest",
            json={"query": "R-893"},
            headers={"fixture-user": "member"},
        ).json()["results"]
        == []
    )
    assert (
        c.post(
            "retrieve/search",
            json={"query": "R-893"},
            headers={"x-axios-workspace": str(uuid4())},
        ).status_code
        == 403
    )
    with ThreadPoolExecutor(max_workers=4) as pool:
        replies = list(
            pool.map(
                lambda u: bool(find(u)["results"]),
                ["owner", "other", "personal", "owner"] * 2,
            )
        )
    assert replies == [True, False, False, True] * 2
    vid = receipt["version_id"]
    assert c.post(f"ingest/versions/{vid}/reprocess").is_success and worker.run_one(dsn)
    after = find()["results"][0]
    assert after["generation"] != row["generation"]
    assert after["context"][0]["generation"] == after["generation"]
    second = upload(c, b"R-894 replaces the original unit.", document_id=did)
    assert worker.run_one(dsn) and not find()["results"]
    assert (
        search(c, "R-894", "EXACT", filters=f).json()["data"]["results"][0][
            "version_id"
        ]
        == second["version_id"]
    )
    assert c.patch("ingest/documents/" + did, json={"lifecycle": "deleted"}).is_success
    assert not search(c, "R-894", filters=f).json()["data"]["results"]
    while worker.run_one(dsn):
        pass


def test_dependency_failure_and_reasoning_handoff(library, accounts, monkeypatch):
    c, dsn = library
    receipt = upload(c, b"Station L-441 has a verified discharge reading.")
    assert worker.run_one(dsn)
    grant = {
        "document_id": receipt["document_id"],
        "principal_id": str(accounts["member"][1]),
        "enabled": True,
    }
    assert c.put("ingest/access", json=grant).is_success
    with monkeypatch.context() as settings:
        full = threading.BoundedSemaphore(1)
        full.acquire()
        settings.setattr(retrieval, "SLOTS", full)
        busy = search(c, "L-441")
        assert busy.status_code == 429 and busy.headers["retry-after"] == "1"
    with monkeypatch.context() as settings:
        settings.setenv("AXIOS_SEARCH_RERANK", "on")
        settings.setenv("AXIOS_RERANK_MODEL_DIR", str(ROOT / "tmp/task06/missing"))
        assert (
            "reranker_unavailable"
            in search(c, "L-441").json()["data"]["trace"]["degraded"]
        )
    monkeypatch.setenv("AXIOS_EMBEDDING_PROVIDER", "no-provider")
    res = search(c, "L-441").json()["data"]
    assert res["results"] and "dense_unavailable" in res["trace"]["degraded"]
    assert search(c, "L-441", "DENSE").status_code == 503
    monkeypatch.setenv("AXIOS_SERVICE_KEY_REASONING", "f" * 48)
    seen = []
    original_client = httpx.Client

    def handoff(req):
        seen.append(json.loads(req.content))
        assert req.headers["x-axios-service"] == "f" * 48
        return httpx.Response(200, json={"data": {"accepted": True}})

    monkeypatch.setattr(
        httpx,
        "Client",
        lambda **kw: original_client(transport=httpx.MockTransport(handoff), **kw),
    )
    body = {"query": "L-441"}
    member = {"fixture-user": "member"}
    assert (
        c.post(
            "reason/reason", json={**body, "evidence": [{}]}, headers=member
        ).status_code
        == 422
    )
    assert c.post("reason/reason", json=body, headers=member).is_success
    assert seen[0]["evidence"][0]["version_id"] == receipt["version_id"]
    original = retrieval.checked_evidence

    def revoke_before_dispatch(db, ids):
        assert c.put("ingest/access", json={**grant, "enabled": False}).is_success
        return original(db, ids)

    monkeypatch.setattr(retrieval, "checked_evidence", revoke_before_dispatch)
    assert c.post("reason/reason", json=body, headers=member).status_code == 409
    assert len(seen) == 1
    assert c.patch(
        "ingest/documents/" + receipt["document_id"], json={"lifecycle": "deleted"}
    ).is_success
    assert worker.run_one(dsn)


def metrics(rels, keys, context, k):
    grades = [rels.get(x, 0) for x in keys[:k]]
    correct = sum(g > 0 for g in grades)

    def dcg(values):
        return sum((2**g - 1) / math.log2(i + 2) for i, g in enumerate(values))

    return {
        "recall": correct / len(rels),
        "precision": correct / k,
        "mrr": next((1 / i for i, g in enumerate(grades, 1) if g), 0),
        "ndcg": dcg(grades) / dcg(sorted(rels.values(), reverse=True)[:k]),
        "context_relevance": sum(x in rels for x in context) / max(1, len(context)),
    }


@pytest.mark.skipif(
    os.getenv("AXIOS_RETRIEVAL_EVAL") != "1",
    reason="requires pinned local MiniLM model files",
)
def test_controlled_experiment(library, monkeypatch):
    c, dsn = library
    monkeypatch.setenv("AXIOS_EMBEDDING_LOCAL_DIR", str(ROOT / "tmp/task06/embed"))
    monkeypatch.setenv("AXIOS_RERANK_MODEL_DIR", str(ROOT / "tmp/task06/rank"))
    cid = c.post("ingest/collections", json={"name": "Task 06 evaluation"}).json()["id"]
    ids = {}
    docs = []
    for key, (title, paragraphs) in DATA["documents"].items():
        receipt = upload(
            c,
            "\n\n".join(paragraphs).encode(),
            title=title,
            filename=key + ".txt",
            collection_id=cid,
        )
        docs.append(receipt["document_id"])
        assert worker.run_one(dsn)
        chunks = c.get(f"ingest/versions/{receipt['version_id']}/preview").json()
        assert len(chunks) == len(paragraphs), (key, chunks)
        ids.update({chunk["id"]: f"{key}:{i}" for i, chunk in enumerate(chunks)})
    report = {
        "k": 5,
        "documents": len(docs),
        "passages": len(ids),
        "queries": len(DATA["queries"]),
        "profiles": {},
    }
    profiles = [
        ("keyword", "SPARSE", False),
        ("dense", "DENSE", False),
        ("hybrid", "HYBRID", False),
        ("reranked", "HYBRID", True),
    ]
    observations = {name: [] for name, _, _ in profiles}
    runs = {name: [] for name, _, _ in profiles}
    negatives = {name: [] for name, _, _ in profiles}

    def run(q, mode, rerank):
        monkeypatch.setenv("AXIOS_SEARCH_RERANK", "on" if rerank else "off")
        start = time.perf_counter()
        resp = search(c, q, mode, top_k=5, filters={"collection_id": cid})
        ms = (time.perf_counter() - start) * 1000
        assert resp.is_success, resp.text
        body = resp.json()["data"]
        assert not body["trace"]["degraded"], body["trace"]
        if body["results"] and rerank:
            assert body["trace"]["rerank_model"]
        return body, ms

    # Prime model sessions and query vectors uniformly before timing warm requests.
    for _, q, _ in DATA["queries"]:
        run(q, "DENSE", False)
    run("cold storage", "HYBRID", True)
    for repeat in range(3):
        for idx, (kind, q, rels) in enumerate(DATA["queries"]):
            rotation = (idx + repeat) % len(profiles)
            for name, mode, rerank in profiles[rotation:] + profiles[:rotation]:
                body, ms = run(q, mode, rerank)
                keys = [ids[r["chunk_id"]] for r in body["results"]]
                if repeat == 0:
                    context = set(keys)
                    context.update(
                        ids[n["chunk_id"]]
                        for r in body["results"]
                        for n in r["context"]
                    )
                    if rels:
                        observations[name].append(metrics(rels, keys, context, 5))
                    else:
                        negatives[name].append(not keys)
                runs[name].append(
                    {
                        "query": q,
                        "repeat": repeat + 1,
                        "passages": keys,
                        "latency_ms": round(ms, 2),
                    }
                )
    for name, _, _ in profiles:
        points = observations[name]
        times = sorted(r["latency_ms"] for r in runs[name])
        summary = {
            k: round(statistics.mean(o[k] for o in points), 4) for k in points[0]
        }
        summary.update(
            p50_ms=round(statistics.median(times), 2),
            p95_ms=times[math.ceil(0.95 * len(times)) - 1],
            unanswerable_abstentions=sum(negatives[name]),
        )
        report["profiles"][name] = {"metrics": summary, "runs": runs[name]}
    if path := os.getenv("AXIOS_RETRIEVAL_REPORT"):
        Path(path).write_text(json.dumps(report, indent=2), encoding="utf8")
    assert all(
        profile["metrics"]["recall"] > 0 for profile in report["profiles"].values()
    )
    for did in docs:
        assert c.patch(
            "ingest/documents/" + did, json={"lifecycle": "deleted"}
        ).is_success
    while worker.run_one(dsn):
        pass
