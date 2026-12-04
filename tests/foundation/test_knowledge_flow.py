"""Exercise the production routers, private files and worker with a disposable session issuer."""

from hashlib import sha256
from uuid import uuid4
from pathlib import Path
import subprocess
import os
import psycopg
from psycopg import sql
from psycopg.conninfo import conninfo_to_dict, make_conninfo
from psycopg.rows import dict_row
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from shared.knowledge import chat, routes, worker, objects
from shared.auth.foundation.store import pool, transaction
from test_knowledge import scope


@pytest.fixture
def library(knowledge_db, accounts, tmp_path, monkeypatch):
    monkeypatch.setenv("AXIOS_PRIVATE_OBJECT_ROOT", str(tmp_path))
    for key in (
        "AXIOS_KNOWLEDGE_PROVIDER",
        "AXIOS_KNOWLEDGE_MODEL_URL",
        "AXIOS_KNOWLEDGE_MODEL",
    ):
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setenv("AXIOS_OBJECT_BACKEND", "local")
    monkeypatch.setenv("AXIOS_OBJECT_BUCKET", "fixture")
    config = conninfo_to_dict(knowledge_db[0])
    with psycopg.connect(knowledge_db[0], autocommit=True) as db:
        if not db.execute(
            "select 1 from pg_roles where rolname='worker_fixture'"
        ).fetchone():
            db.execute(
                sql.SQL(
                    "create role worker_fixture login password {} in role axios_index_worker"
                ).format(sql.Literal(config["password"]))
            )
    config["user"] = "worker_fixture"
    app = FastAPI()
    app.include_router(routes.router)
    app.include_router(chat.router)

    @app.middleware("http")
    async def bound_fixture(req, call_next):
        req.state.session = accounts[req.headers.get("fixture-user", "owner")][0]
        req.state.audit_id = uuid4()
        return await call_next(req)

    return TestClient(app, base_url="http://fixture.test/api/v1"), make_conninfo(
        **config
    )


def upload(client, body=b"Pump P-101 and valve V-101.", user="owner", **options):
    headers = {"fixture-user": user}
    data = {
        "filename": "inspection.txt",
        "size": len(body),
        "sha256": sha256(body).hexdigest(),
        "request_key": str(uuid4()),
        **options,
    }
    reply = client.post("ingest/uploads", json=data, headers=headers)
    assert reply.status_code == 201, reply.text
    receipt = reply.json()
    url = "ingest/uploads/" + receipt["version_id"] + "/content"
    assert client.put(url, content=b"wrong", headers=headers).status_code == 422
    for _ in range(2):
        r = client.put(url, content=body, headers=headers)
        assert r.status_code == 200, r.text
    assert (
        client.post("ingest/uploads", json=data, headers=headers).json()["version_id"]
        == receipt["version_id"]
    )
    return receipt


def test_assistant_abstains_without_authorized_evidence(library, monkeypatch):
    client, _ = library

    def unexpected_inference(*_):
        pytest.fail("Inference must not receive a question with no authorized evidence")

    monkeypatch.setattr(chat, "infer", unexpected_inference)
    reply = client.post(
        "assistant/chat",
        json={"message": "unreferenced-evidence-14a-7f0dd"},
        headers={"fixture-user": "second", "idempotency-key": str(uuid4())},
    )
    assert reply.status_code == 200
    assert reply.json()["answer"] == chat.extractive_answer([])
    assert reply.json()["citations"] == []


def test_end_to_end(library, knowledge_db, accounts, monkeypatch):
    client, dsn = library
    collection = client.post(
        "ingest/collections", json={"name": "Operations", "visibility": "workspace"}
    )
    assert collection.status_code == 201, collection.text
    cid = collection.json()["id"]
    body = b"Pump P-101 and valve V-101."
    rec = upload(client, body, collection_id=cid)
    did, vid = rec["document_id"], rec["version_id"]
    document = "ingest/documents/" + did
    content = "ingest/versions/" + vid + "/download"
    member = {"fixture-user": "member"}
    assert client.get(content).content == body
    assert client.get(content, headers=member).status_code == 404
    assert worker.run_one(dsn)
    assert client.get(document).json()["versions"][0]["state"] == "indexed"

    def find(user, mode):
        r = client.post(
            "retrieve/search",
            json={"query": "P-101", "search_type": mode},
            headers={"fixture-user": user},
        )
        assert r.status_code == 200, r.text
        return [x for x in r.json()["data"]["results"] if x["document_id"] == did]

    for mode in ("HYBRID", "SPARSE", "DENSE"):
        assert find("owner", mode) and not find("member", mode)
    grant = {
        "document_id": did,
        "principal_id": str(accounts["member"][1]),
        "enabled": True,
    }
    assert client.put("ingest/access", json=grant).is_success
    assert find("member", "SPARSE")
    monkeypatch.setattr(
        chat, "infer", lambda p, m: ("Fixture inference saw the pump.", "fixture")
    )
    answer = client.post(
        "assistant/chat",
        json={"message": "P-101"},
        headers={**member, "idempotency-key": str(uuid4())},
    )
    assert answer.is_success, answer.text
    turn = answer.json()
    history = "assistant/conversations/" + turn["conversation_id"]
    assert turn["citations"][0]["version_id"] == vid
    assert client.get(history).status_code == 404
    assert len(client.get(history, headers=member).json()["messages"]) == 2
    second = upload(client, b"Updated P-202 status.", document_id=did)
    assert worker.run_one(dsn)
    assert not find("member", "SPARSE")
    assert client.get(document).json()["active_version"] == second["version_id"]
    assert (
        client.get(history, headers=member).json()["messages"][-1]["citations"][0][
            "version_id"
        ]
        == vid
    )
    assert client.put("ingest/access", json={**grant, "enabled": False}).is_success
    assert client.get(content, headers=member).status_code == 404
    assert len(client.get(history, headers=member).json()["messages"]) == 1
    with psycopg.connect(dsn) as db, pytest.raises(
        psycopg.errors.InsufficientPrivilege
    ):
        db.execute("select * from knowledge.chunks")
    assert client.patch(document, json={"lifecycle": "deleted"}).is_success
    while worker.run_one(dsn):
        pass
    assert client.get(content).status_code == 404
    assert not list(Path(os.environ["AXIOS_PRIVATE_OBJECT_ROOT"]).rglob("original"))
    assert (
        client.get(history, headers=member).json()["messages"][-1]["content"]
        == "[Source removed]"
    )


def test_restart_fence_and_personal(library, knowledge_db):
    client, dsn = library
    rec = upload(client, user="personal")
    vid = rec["version_id"]
    with psycopg.connect(dsn, row_factory=dict_row) as db:
        first = db.execute("select * from knowledge.claim()").fetchone()
    assert str(first["id"]) == vid
    pool().close()
    pool.cache_clear()
    subprocess.run(
        knowledge_db[2] + ["restart", "-m", "fast"],
        check=True,
        stdout=subprocess.DEVNULL,
    )
    with psycopg.connect(knowledge_db[0]) as db:
        db.execute(
            "update knowledge.jobs set lease_until=now()-interval '1 second' where id=%s",
            (first["job_id"],),
        )
    assert worker.run_one(dsn)
    with psycopg.connect(dsn) as db:
        assert db.execute(
            "select knowledge.finish(%s,%s,'[]')", (first["job_id"], first["token"])
        ).fetchone() == (False,)
    path = "ingest/documents/" + rec["document_id"]
    assert (
        client.get(path, headers={"fixture-user": "personal"}).json()["active_version"]
        == vid
    )
    assert client.get(path, headers={"fixture-user": "second"}).status_code == 404
    assert (
        client.patch(
            path, headers={"fixture-user": "personal"}, json={"visibility": "workspace"}
        ).status_code
        == 403
    )
    assert (
        client.get(
            path,
            headers={"fixture-user": "personal", "x-axios-workspace": str(uuid4())},
        ).status_code
        == 403
    )
    replacement = upload(
        client, b"New bytes", user="personal", document_id=rec["document_id"]
    )
    with psycopg.connect(dsn, row_factory=dict_row) as db:
        stale = db.execute("select * from knowledge.claim()").fetchone()
    assert str(stale["id"]) == replacement["version_id"]
    assert client.patch(
        path, headers={"fixture-user": "personal"}, json={"lifecycle": "deleted"}
    ).is_success
    with psycopg.connect(dsn) as db:
        assert db.execute(
            "select knowledge.finish(%s,%s,'[]')", (stale["job_id"], stale["token"])
        ).fetchone() == (False,)
    while worker.run_one(dsn):
        pass


def test_storage_validation(library, knowledge_db):
    client, dsn = library
    for filename in ("../a.txt", "diagram.psd", "x.exe"):
        assert client.post(
            "ingest/uploads",
            json={
                "filename": filename,
                "size": 3,
                "sha256": "a" * 64,
                "request_key": str(uuid4()),
            },
        ).status_code in (415, 422)
    body = b"t\x00x"
    r = client.post(
        "ingest/uploads",
        json={
            "filename": "bad.txt",
            "size": 3,
            "sha256": sha256(body).hexdigest(),
            "request_key": str(uuid4()),
        },
    ).json()
    assert (
        client.put(
            "ingest/uploads/" + r["version_id"] + "/content", content=body
        ).status_code
        == 415
    )
    with psycopg.connect(knowledge_db[0]) as db:
        db.execute(
            "update knowledge.versions set expires_at=now()-interval '1 second' where id=%s",
            (r["version_id"],),
        )
    assert worker.run_one(dsn)
    assert (
        client.get("ingest/versions/" + r["version_id"] + "/download").status_code
        == 404
    )


def test_collection_ceiling_graph_and_workspace(library, knowledge_db, accounts):
    client, dsn = library
    coll = client.post("ingest/collections", json={"name": "Plans"}).json()["id"]
    r = upload(client, collection_id=coll, visibility="collection")
    did = r["document_id"]
    assert worker.run_one(dsn)
    second = upload(client, user="other")
    assert worker.run_one(dsn)
    member = {"fixture-user": "member"}

    def grant(enabled):
        return client.put(
            "ingest/access",
            json={"collection_id": coll, "org_role": "member", "enabled": enabled},
        )

    with psycopg.connect(knowledge_db[0], row_factory=dict_row) as db:

        def entities(version):
            return db.execute(
                "select e.* from knowledge.entities e join knowledge.chunks h on e.evidence=h.id where h.version_id=%s",
                (version,),
            ).fetchall()

        local = entities(r["version_id"])
        a, b = local[0], entities(second["version_id"])[0]
        # A retained pre-Graphify assertion still obeys both endpoint ACLs during rollout.
        db.execute("insert into knowledge.edges(tenant_id,workspace_id,evidence,source_id,target_id,kind) values(%s,%s,%s,%s,%s,'co_mentioned') on conflict do nothing",
                   (a["tenant_id"],a["workspace_id"],a["evidence"],a["id"],local[1]["id"]))
        with pytest.raises(psycopg.errors.ForeignKeyViolation), db.transaction():
            db.execute(
                "insert into knowledge.edges(tenant_id,workspace_id,evidence,source_id,target_id,kind) values(%s,%s,%s,%s,%s,'test')",
                (a["tenant_id"], a["workspace_id"], a["evidence"], a["id"], b["id"]),
            )
        other_space = db.execute(
            "insert into tenancy.workspaces(tenant_id,name) values(%s,'Second workspace') returning id",
            (a["tenant_id"],),
        ).fetchone()["id"]
    graph = "ingest/entities/" + str(a["id"]) + "/neighbors"
    assert client.get(graph, headers=member).status_code == 404
    assert grant(True).is_success
    assert len(client.get(graph, headers=member).json()) == 1
    assert (
        client.get(
            "ingest/documents/" + did, headers={"x-axios-workspace": str(other_space)}
        ).status_code
        == 404
    )
    assert (
        grant(False).is_success and client.get(graph, headers=member).status_code == 404
    )
    assert client.get("ingest/documents/" + did, headers=member).status_code == 404


def test_errors_cancellation_and_replay(library, knowledge_db):
    client, dsn = library
    key = str(uuid4())
    first = client.post(
        "ingest/documents/upload",
        files={"file": ("a.txt", b"accepted", "text/plain")},
        headers={"idempotency-key": key},
    )
    assert first.status_code == 202, first.text
    did = first.json()["data"]["document_id"]
    assert (
        client.post(
            "ingest/documents/upload",
            files={"file": ("a.txt", b"changed", "text/plain")},
            headers={"idempotency-key": key},
        ).status_code
        == 409
    )
    path = "ingest/documents/" + did
    job = client.get(path).json()["versions"][0]["job_id"]
    assert client.post("ingest/jobs/" + job + "/cancel").is_success
    assert client.post("ingest/jobs/" + job + "/retry").is_success
    assert worker.run_one(dsn)
    assert client.get(path).json()["state"] == "indexed"
    r = client.post(
        "assistant/chat",
        json={"message": "inspection"},
        headers={"idempotency-key": str(uuid4())},
    )
    assert r.status_code == 503
    cid = client.get("assistant/conversations").json()["conversations"][0][
        "conversation_id"
    ]
    assert (
        client.get("assistant/conversations/" + cid).json()["messages"][-1]["state"]
        == "failed"
    )
    result = client.patch("assistant/conversations/" + cid)
    assert result.is_success, result.text
    assert client.get("assistant/conversations/" + cid).status_code == 404


def test_paired_restore(library, knowledge_db, monkeypatch, tmp_path):
    import shutil

    client, dsn = library
    receipt = upload(client, b"Restore test for P-450.")
    assert worker.run_one(dsn)
    params = conninfo_to_dict(knowledge_db[0])
    env = dict(os.environ, PGPASSWORD=params["password"])
    connection = ["-h", params["host"], "-p", params["port"], "-U", params["user"]]
    archive = tmp_path / "database.dump"
    replica = tmp_path / "recovered-objects"
    with psycopg.connect(knowledge_db[0], autocommit=True, row_factory=dict_row) as db:
        row = db.execute(
            "select * from knowledge.versions where id=%s", (receipt["version_id"],)
        ).fetchone()
        source = objects.location(row)
        target = replica / objects.key(row)
        target.parent.mkdir(parents=True)
        shutil.copyfile(source, target)
        subprocess.run(
            ["pg_dump", *connection, "-Fc", "-f", archive, "clean"], check=True, env=env
        )
        db.execute("create database recovered")
    subprocess.run(
        ["pg_restore", *connection, "--exit-on-error", "-d", "recovered", archive],
        check=True,
        env=env,
    )
    monkeypatch.setenv("AXIOS_PRIVATE_OBJECT_ROOT", str(replica))
    monkeypatch.setenv(
        "AXIOS_RUNTIME_DSN", knowledge_db[1].rsplit("/", 1)[0] + "/recovered"
    )
    pool().close()
    pool.cache_clear()
    try:
        path = "ingest/versions/" + receipt["version_id"] + "/download"
        assert client.get(path).content == b"Restore test for P-450."
        assert client.get(path, headers={"fixture-user": "other"}).status_code == 404
    finally:
        pool().close()
        pool.cache_clear()


def test_orphan_and_input_boundaries(library, knowledge_db):
    client, dsn = library
    data = b"Orphaned but valid."
    info = {
        "filename": "original.md",
        "request_key": str(uuid4()),
        "sha256": sha256(data).hexdigest(),
        "size": len(data),
    }
    assert (
        client.post(
            "ingest/uploads", json=info, headers={"fixture-user": "viewer"}
        ).status_code
        == 403
    )
    assert (
        client.post(
            "ingest/uploads", json={**info, "size": objects.MAX_BYTES + 1}
        ).status_code
        == 422
    )
    r = client.post("ingest/uploads", json=info).json()
    with psycopg.connect(knowledge_db[0], row_factory=dict_row) as db:
        row = db.execute(
            "select * from knowledge.versions where id=%s", (r["version_id"],)
        ).fetchone()
        objects.write(row, data)
        db.execute(
            "update knowledge.versions set expires_at=now()-interval '1 second' where id=%s",
            (r["version_id"],),
        )
    assert objects.location(row).is_file()
    assert (
        client.put(
            "ingest/uploads/" + r["version_id"] + "/content", content=data
        ).status_code
        == 409
    )
    assert worker.run_one(dsn)
    assert not objects.location(row).exists()
    assert (
        client.get("ingest/versions/" + r["version_id"] + "/download").status_code
        == 404
    )
    with psycopg.connect(knowledge_db[1]) as db:
        assert db.execute("select count(*) from knowledge.documents").fetchone() == (0,)


def test_generation_order_and_restricted_prompt(
    library, accounts, knowledge_db, monkeypatch
):
    from psycopg.types.json import Jsonb
    from shared.knowledge.indexing import extract

    client, dsn = library
    old = b"CONFIDENTIAL-48105 plate inspection."
    new = b"CONFIDENTIAL-48106 revised inspection."
    r = upload(client, old)
    v = upload(client, new, document_id=r["document_id"])
    with psycopg.connect(dsn, autocommit=True, row_factory=dict_row) as db:
        first = db.execute("select * from knowledge.claim()").fetchone()
        last = db.execute("select * from knowledge.claim()").fetchone()
        for job, body in ((last, new), (first, old)):
            assert db.execute(
                "select knowledge.finish(%s,%s,%s) as ok",
                (job["job_id"], job["token"], Jsonb(extract(body))),
            ).fetchone()["ok"]
    assert (
        client.get("ingest/documents/" + r["document_id"]).json()["active_version"]
        == v["version_id"]
    )

    def capture(messages, model):
        assert all("CONFIDENTIAL-481" not in m["content"] for m in messages)
        return "Fixture response", "fixture"

    monkeypatch.setattr(chat, "infer", capture)
    assert client.post(
        "assistant/chat",
        json={"message": "plate inspection"},
        headers={"fixture-user": "member", "idempotency-key": str(uuid4())},
    ).is_success
    with psycopg.connect(knowledge_db[0], autocommit=True) as db:
        db.execute(
            "update organizations.memberships set active=false where principal_id=%s",
            (accounts["member"][1],),
        )
        try:
            assert (
                client.get(
                    "ingest/documents", headers={"fixture-user": "member"}
                ).status_code
                == 403
            )
        finally:
            db.execute(
                "update organizations.memberships set active=true where principal_id=%s",
                (accounts["member"][1],),
            )


def test_mixed_runtime_login_rejected(library, knowledge_db):
    client, _ = library
    with psycopg.connect(knowledge_db[0], autocommit=True) as db:
        db.execute("grant axios_index_worker to runtime_fixture")
        try:
            assert client.get("ingest/documents").status_code == 503
        finally:
            db.execute("revoke axios_index_worker from runtime_fixture")
