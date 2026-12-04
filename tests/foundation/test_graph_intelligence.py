"""Integration with real Graphify, Neo4j/Bolt, private HTTP boundary and scoped PostgreSQL."""

import importlib
import json
import os
import socket
import statistics
import subprocess
import threading
import time
from pathlib import Path
from uuid import uuid4

import httpx
import psycopg
import pytest
import uvicorn
from fastapi import FastAPI
from psycopg import sql
from psycopg.conninfo import conninfo_to_dict, make_conninfo
from shared.knowledge import worker
from shared.service_boundary import ServiceBoundary
from test_knowledge_flow import library, upload

ROOT = Path(__file__).resolve().parents[2]
pytestmark = pytest.mark.skipif(
    not os.getenv("AXIOS_GRAPH_TEST_URI"),
    reason="requires a dedicated Neo4j test instance",
)


@pytest.fixture
def service(knowledge_db, monkeypatch):
    monkeypatch.setenv("AXIOS_NEO4J_URI", os.environ["AXIOS_GRAPH_TEST_URI"])
    monkeypatch.setenv("AXIOS_NEO4J_PASSWORD", os.environ["AXIOS_GRAPH_TEST_PASSWORD"])
    monkeypatch.setenv("AXIOS_GRAPH_ENABLED", "1")
    monkeypatch.setenv(
        "AXIOS_SERVICE_KEY_KNOWLEDGE", "test-graph-credential-" + str(uuid4())
    )
    pkg = "services.knowledge-service.app.graph."
    api, storage, consumer = [
        importlib.import_module(pkg + n) for n in ("api", "store", "worker")
    ]
    cfg = conninfo_to_dict(knowledge_db[0])
    with psycopg.connect(knowledge_db[0], autocommit=True) as db:
        if not db.execute(
            "select 1 from pg_roles where rolname='graph_fixture'"
        ).fetchone():
            db.execute(
                sql.SQL(
                    "create role graph_fixture login password {} in role axios_graph_worker"
                ).format(sql.Literal(cfg["password"]))
            )
    cfg["user"] = "graph_fixture"
    graph_dsn = make_conninfo(**cfg)
    storage.initialize()
    app = FastAPI()
    app.include_router(api.router)
    app.add_middleware(ServiceBoundary, service="knowledge")
    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    server = uvicorn.Server(uvicorn.Config(app, log_level="error", access_log=False))
    thread = threading.Thread(
        target=server.run, kwargs={"sockets": [sock]}, daemon=True
    )
    thread.start()
    try:
        for _ in range(200):
            if server.started:
                break
            time.sleep(0.025)
        assert server.started
        url = "http://127.0.0.1:" + str(sock.getsockname()[1])
        monkeypatch.setenv("SERVICE_URL_KNOWLEDGE", url)
        assert (
            httpx.post(
                url + "/internal/graph/window", json={}, trust_env=False
            ).status_code
            == 403
        )
        yield consumer, storage, graph_dsn
    finally:
        server.should_exit = True
        thread.join(timeout=5)
        sock.close()
        storage.driver().close()
        storage.driver.cache_clear()


def test_focused_review_uses_bounded_key_lookup(service):
    _, storage, _ = service
    scope = f"fixture/{uuid4()}"
    foreign = f"fixture/{uuid4()}"
    with storage.driver().session(database="neo4j") as db:
        db.run("CALL db.awaitIndexes(30)").consume()
        for owner in (scope, foreign):
            db.run(
                """UNWIND range(1,128) as i
                   CREATE (f:GraphFact {key:$owner+'/'+toString(i),scope:$owner,
                           id:toString(i),chunk:'origin',proof:['origin','support']})
                   MERGE (a:GraphEntity {key:$owner+'/a'}) MERGE (b:GraphEntity {key:$owner+'/b'})
                   CREATE (f)-[:SUBJECT]->(a),(f)-[:OBJECT]->(b)""",
                owner=owner,
            ).consume()
        try:
            chunks = ["origin", "support"]
            assert [fact["key"] for fact in storage.read(scope, chunks, "64")] == [
                f"{scope}/64"
            ]
            assert storage.read(scope, ["origin"], "64") == []
            assert [fact["key"] for fact in storage.read(foreign, chunks, "64")] == [
                f"{foreign}/64"
            ]
            db.run(
                "MATCH (f:GraphFact {key:$key}) SET f.scope=$foreign",
                key=f"{scope}/65",
                foreign=foreign,
            ).consume()
            assert storage.read(scope, chunks, "65") == []
            result = db.run(
                "PROFILE " + storage.FOCUSED_QUERY,
                scope=scope,
                chunks=chunks,
                focus="64",
                key=f"{scope}/64",
            )
            assert len(list(result)) == 1

            def walk(plan):
                yield plan
                for child in plan.get("children", []):
                    yield from walk(child)

            operators = list(walk(result.consume().profile))
            assert any("NodeUniqueIndexSeek" in p["operatorType"] for p in operators)
            assert sum(p.get("dbHits", 0) for p in operators) < 50
        finally:
            db.run(
                "MATCH (f:GraphFact) WHERE f.scope IN $scopes DETACH DELETE f",
                scopes=[scope, foreign],
            ).consume()
            db.run(
                "MATCH (n:GraphEntity) WHERE n.key IN $keys AND NOT (n)--() DELETE n",
                keys=[f"{owner}/{node}" for owner in (scope, foreign) for node in ("a", "b")],
            ).consume()


def test_projection_and_authorized_retrieval(
    library, knowledge_db, service, accounts, monkeypatch
):
    client, dsn = library
    consumer, storage, gdsn = service

    def drain():
        while consumer.run_one(gdsn):
            pass

    def explore(receipt, user="owner", **query):
        return client.get(
            "ingest/graph",
            params={"document_id": receipt["document_id"], **query},
            headers={"fixture-user": user},
        )

    def tag(receipt, name):
        return next(
            r
            for r in client.get(
                "ingest/versions/" + receipt["version_id"] + "/identifiers"
            ).json()
            if r["name"] == name
        )

    def index(text, title, user="owner"):
        r = upload(client, text.encode(), user=user, title=title)
        assert worker.run_one(dsn)
        return r

    drain()
    # Run the actual pre-cutover PL/pgSQL builder on the same representative originals.
    old = (ROOT / "database/migrations/004_03_processing.sql").read_text("utf8")
    old = old[
        old.index("CREATE FUNCTION knowledge.finish") : old.index(
            "CREATE FUNCTION knowledge.retry_job"
        )
    ].replace("CREATE FUNCTION", "CREATE OR REPLACE FUNCTION", 1)
    cutover = (ROOT / "database/migrations/008_02_cutover.sql").read_text("utf8")
    cases = [
        ("Transfer specification", "P-101 feeds V-202.", "P-101", "feeds", "V-202"),
        (
            "Control narrative",
            "PLC-301 controls M-302.",
            "PLC-301",
            "controls",
            "M-302",
        ),
        (
            "Instrumentation schedule",
            "PT-401 monitors TK-402.",
            "PT-401",
            "monitors",
            "TK-402",
        ),
        (
            "Isolation procedure",
            "XV-501 isolates HX-502.",
            "XV-501",
            "isolates",
            "HX-502",
        ),
        ("Engineering review", "M-601 may drive P-602.", "M-601", "drive", "P-602"),
    ]
    receipts = []
    with psycopg.connect(knowledge_db[0], autocommit=True) as db:
        db.execute(old)
        baseline_start = time.perf_counter()
        for title, text, *_ in cases:
            receipts.append(index(text, title))
        legacy_pipeline_ms = (time.perf_counter() - baseline_start) * 1000
        with pytest.raises(psycopg.errors.ObjectNotInPrerequisiteState):
            db.execute(cutover)
        db.execute("rollback")
        versions = [r["version_id"] for r in receipts]
        baseline = db.execute(
            """select u.name,l.kind,v.name from knowledge.edges l join knowledge.entities u on u.id=l.source_id
                                join knowledge.entities v on v.id=l.target_id join knowledge.chunks c on c.id=l.evidence
                                where c.version_id=any(%s::uuid[])""",
            (versions,),
        ).fetchall()
    start = time.perf_counter()
    drain()
    sync_ms = (time.perf_counter() - start) * 1000
    with psycopg.connect(knowledge_db[0], autocommit=True) as db:
        db.execute(cutover)

    # A second organization admits identical bytes independently. Include the same
    # upload/retry and Task 05 publication steps in both full-pipeline measurements.
    begin = time.perf_counter()
    comparison = [index(text, title, "other") for title, text, *_ in cases]
    drain()
    graph_pipeline_ms = (time.perf_counter() - begin) * 1000
    for receipt in comparison:
        reply = explore(receipt, "other", uncertain=True)
        assert reply.is_success, reply.text
        assert reply.json()["relationships"]
        assert explore(receipt).status_code == 404

    golden = {(a, k, b) for _, _, a, k, b in cases}
    predicted = set()
    observed_entities = set()
    for r in receipts:
        reply = explore(r, uncertain=True)
        assert reply.is_success, reply.text
        for f in reply.json()["relationships"]:
            if f["origin"] == "industrial-grammar":
                predicted.add((f["al"], f["kind"], f["bl"]))
            if f.get("am"):
                observed_entities.add(f["al"])
            if f.get("bm"):
                observed_entities.add(f["bl"])
    assert predicted == golden
    mention = tag(receipts[0], "P-101")["entity_id"]
    old_shape = client.get("ingest/entities/" + mention + "/neighbors")
    assert old_shape.is_success and any(
        r["name"] == "V-202" and r["kind"] == "feeds" for r in old_shape.json()
    )
    uncertain = next(
        f
        for f in explore(receipts[-1], uncertain=True).json()["relationships"]
        if f["origin"] == "industrial-grammar"
    )
    assert uncertain["confidence"] == "INFERRED"
    assert uncertain["id"] not in {
        f["id"] for f in explore(receipts[-1]).json()["relationships"]
    }
    decision = {
        "fact_id": uncertain["id"],
        "chunk_id": uncertain["chunk"],
        "decision": "accepted",
    }
    assert client.put("ingest/graph/review", json=decision).is_success
    assert any(
        f["confirmed"] and f["id"] == uncertain["id"]
        for f in explore(receipts[-1]).json()["relationships"]
    )
    assert client.put(
        "ingest/graph/review", json={**decision, "decision": "rejected"}
    ).is_success
    assert uncertain["id"] not in {
        f["id"] for f in explore(receipts[-1], uncertain=True).json()["relationships"]
    }
    private = index("TW-55 controls SR-80.", "Instrument register")
    foreign = index("P-101 feeds SEC-99.", "Confidential", "other")
    for receipt, identifier in ((receipts[0], "P-101"), (private, "TW-55")):
        eid = tag(receipt, identifier)["entity_id"]
        assert client.put(
            "ingest/entities/" + eid + "/asset",
            json={"site_key": "north", "asset_key": "transfer-line"},
        ).is_success
    drain()
    q = {"query": "P-101", "top_k": 8}

    def search(user="owner"):
        r = client.post("retrieve/search", json=q, headers={"fixture-user": user})
        assert r.is_success, r.text
        return r.json()["data"]

    monkeypatch.setenv("AXIOS_GRAPH_ENABLED", "0")
    hybrid = search()
    monkeypatch.setenv("AXIOS_GRAPH_ENABLED", "1")
    assisted = search()
    expected = {receipts[0]["document_id"], private["document_id"]}

    def recall(res):
        return len({h["document_id"] for h in res["results"]} & expected) / len(
            expected
        )

    assert recall(assisted) > recall(hybrid), assisted["trace"]
    assert foreign["document_id"] not in {h["document_id"] for h in assisted["results"]}
    grant = {
        "document_id": receipts[0]["document_id"],
        "principal_id": str(accounts["member"][1]),
    }
    assert client.put("ingest/access", json={**grant, "enabled": True}).is_success
    assert explore(receipts[0], "member").json()["nodes"]
    assert private["document_id"] not in {
        h["document_id"] for h in search("member")["results"]
    }
    assert client.put("ingest/access", json={**grant, "enabled": False}).is_success
    for user in ("member", "other", "personal"):
        assert explore(receipts[0], user).status_code == 404
    assert "SEC-99" not in str(explore(receipts[0], uncertain=True).json())
    # Simulate a process loss after the remote commit and before the PostgreSQL acknowledgement.
    with psycopg.connect(knowledge_db[0], autocommit=True) as db:
        db.execute("select graph.enqueue(%s)", (private["document_id"],))
    with psycopg.connect(gdsn, autocommit=True) as db:
        key = db.execute("select * from graph.claim()").fetchone()
        snap = db.execute("select graph.snapshot(%s,%s,%s)", key).fetchone()[0]
        facts = consumer.project(snap)
        storage.write(snap, facts)
    with psycopg.connect(knowledge_db[0], autocommit=True) as db:
        db.execute(
            "update graph.sync set available_at=now() where document_id=%s",
            (private["document_id"],),
        )
    drain()
    rows = explore(private, uncertain=True).json()["relationships"]
    assert len(rows) == len({f["id"] for f in rows}) and rows
    if container := os.getenv("AXIOS_GRAPH_TEST_CONTAINER"):
        assert container.startswith("axios-task08-test-")
        subprocess.run(
            ["docker", "restart", container], check=True, capture_output=True
        )
        for _ in range(90):
            try:
                storage.driver().verify_connectivity()
                break
            except Exception:
                time.sleep(1)
        for _ in range(20):
            persisted = explore(private, uncertain=True)
            if persisted.is_success:
                break
            time.sleep(1)
        assert persisted.is_success, persisted.text
        assert {f["id"] for f in persisted.json()["relationships"]} == {
            f["id"] for f in rows
        }
    for filename in ("measurements.xlsx", "schematic.pdf"):
        artifact = upload(
            client,
            (ROOT / "tests/ingestion/corpus" / filename).read_bytes(),
            title=filename,
            filename=filename,
        )
        assert worker.run_one(dsn)
        drain()
        view = explore(artifact).json()
        if filename.endswith("xlsx"):
            assert any(
                f["kind"] == "recorded_value" for f in view["relationships"]
            ), view
        else:
            assert any(
                n["label"].startswith("Figure block") for n in view["nodes"]
            ), view
        receipts.append(artifact)
    times = []
    for _ in range(21):
        begin = time.perf_counter()
        assert explore(receipts[0]).is_success
        times.append((time.perf_counter() - begin) * 1000)
    if out := os.getenv("AXIOS_GRAPH_REPORT"):
        from importlib.metadata import version

        Path(out).write_text(
            json.dumps(
                {
                    "graphify": version("graphifyy"),
                    "cases": cases,
                    "legacy_edges": baseline,
                    "industrial_edges": sorted(predicted),
                    "entity_precision": len(
                        observed_entities & {v for a, _, b in golden for v in (a, b)}
                    )
                    / len(observed_entities),
                    "entity_recall": len(
                        observed_entities & {v for a, _, b in golden for v in (a, b)}
                    )
                    / len({v for a, _, b in golden for v in (a, b)}),
                    "legacy_typed_precision": len(set(baseline) & golden)
                    / max(1, len(set(baseline))),
                    "graphify_typed_precision": len(predicted & golden)
                    / len(predicted),
                    "legacy_full_pipeline_ms": legacy_pipeline_ms,
                    "graphify_full_pipeline_ms": graph_pipeline_ms,
                    "sync_ms": sync_ms,
                    "samples_ms": times,
                    "p50_ms": statistics.median(times),
                    "p95_ms": sorted(times)[19],
                    "hybrid_document_recall_at_8": recall(hybrid),
                    "graph_document_recall_at_8": recall(assisted),
                    "model_tokens": 0,
                },
                indent=2,
            ),
            encoding="utf8",
        )
    for r in receipts + [private, foreign] + comparison:
        assert client.patch(
            "ingest/documents/" + r["document_id"],
            json={"lifecycle": "deleted"},
            headers={
                "fixture-user": "other" if r == foreign or r in comparison else "owner"
            },
        ).is_success
        assert worker.run_one(dsn)
    assert explore(private).status_code == 404
    with monkeypatch.context() as m:
        m.setattr(
            consumer, "write", lambda *_: (_ for _ in ()).throw(ConnectionError())
        )
        with pytest.raises(ConnectionError):
            consumer.run_one(gdsn)
    with psycopg.connect(knowledge_db[0], autocommit=True) as db:
        db.execute(
            "update graph.sync set available_at=now() where last_error='projection_failed'"
        )
    drain()
    storage.write(snap, facts)
    assert not storage.read(
        snap["tenant"] + "/" + snap["workspace"], [c["id"] for c in snap["chunks"]]
    )


def test_parallel_assertions_preserve_confidence(tmp_path):
    engine = importlib.import_module("services.knowledge-service.app.graph.engine")
    chunk = {
        "id": str(uuid4()),
        "section": "Operations / Specifications",
        "block": 0,
        "legacy": [],
        "text": "P-101 feeds V-202. P-101 may isolate V-202.",
        "mentions": [{"name": name, "id": str(uuid4())} for name in ("P-101", "V-202")],
    }
    facts = engine.extract(str(uuid4()), chunk, tmp_path)
    assert any(f["al"] == "Operations" and f["bl"] == "Specifications" for f in facts)
    assert {
        (f["kind"], f["confidence"])
        for f in facts
        if f["origin"] == "industrial-grammar"
    } == {("feeds", "EXTRACTED"), ("isolate", "INFERRED")}


def test_headless_semantic_adapter(monkeypatch, tmp_path):
    """A local HTTP fixture checks the upstream Ollama transport and evidence classification."""
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

    model_output = {
        "nodes": [
            {
                "id": "a",
                "label": "P-101",
                "file_type": "concept",
                "source_file": "source.txt",
            },
            {
                "id": "b",
                "label": "seal inspection",
                "file_type": "concept",
                "source_file": "source.txt",
            },
        ],
        "edges": [
            {
                "source": "a",
                "target": "b",
                "relation": "requires",
                "confidence": "AMBIGUOUS",
                "source_file": "source.txt",
                "weight": 1,
            }
        ],
        "hyperedges": [],
    }

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            assert "P-101" in str(body["messages"])
            content = json.dumps(model_output)
            if self.path.endswith("/api/chat"):
                envelope = {
                    "message": {"role": "assistant", "content": content},
                    "done": True,
                    "prompt_eval_count": 20,
                    "eval_count": 11,
                }
            else:
                envelope = {
                    "id": "fixture",
                    "object": "chat.completion",
                    "created": 1,
                    "model": "fixture",
                    "choices": [
                        {
                            "index": 0,
                            "finish_reason": "stop",
                            "message": {"role": "assistant", "content": content},
                        }
                    ],
                    "usage": {
                        "prompt_tokens": 20,
                        "completion_tokens": 11,
                        "total_tokens": 31,
                    },
                }
            raw = json.dumps(envelope).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

        def log_message(self, *args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        url = f"http://127.0.0.1:{server.server_port}/v1"
        monkeypatch.setenv("OLLAMA_BASE_URL", url)
        monkeypatch.setenv("GRAPHIFY_API_TIMEOUT", "5")
        from graphify import llm

        monkeypatch.setitem(llm.BACKENDS["ollama"], "base_url", url)
        engine = importlib.import_module("services.knowledge-service.app.graph.engine")
        cid, mid, asset = map(str, (uuid4(), uuid4(), uuid4()))
        facts = engine.extract(
            str(uuid4()),
            {
                "id": cid,
                "block": 0,
                "section": "Inspection",
                "text": "P-101 requires seal inspection.",
                "mentions": [{"name": "P-101", "id": mid, "asset": asset}],
                "legacy": [],
            },
            tmp_path,
            "fixture",
        )
        scored = next(f for f in facts if f["origin"] == "semantic")
        assert (
            scored["confidence"],
            scored["uncertain"],
            scored["a"],
            scored["proof"],
        ) == ("AMBIGUOUS", True, asset, [cid])
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=5)
