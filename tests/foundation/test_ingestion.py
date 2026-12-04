"""Task 05 contracts under real Task 03 sessions, file storage and PostgreSQL RLS."""

from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import time

import pytest
import psycopg
from shared.knowledge import ingestion, worker
from shared.auth.foundation.store import transaction
from test_knowledge_flow import library, upload
from test_knowledge import scope

ROOT = Path(__file__).resolve().parents[2]
CORPUS = ROOT / "tests/ingestion/corpus"


def test_generations_dedup_and_revocation(library, knowledge_db, accounts, monkeypatch):
    client, dsn = library
    body = ("Check P-410 at 12 kPa. " * 160).encode()
    doc = upload(client, body)
    assert worker.run_one(dsn)
    vid = doc["version_id"]
    path = "ingest/versions/" + vid
    with transaction() as db:
        scope(db, accounts, "owner")
        first = db.execute(
            "select active_generation from knowledge.versions where id=%s", (vid,)
        ).fetchone()["active_generation"]
        chunks = db.execute(
            "select content,parent_chunk_id from knowledge.chunks where version_id=%s order by ordinal",
            (vid,),
        ).fetchall()
        assert len(chunks) > 1 and chunks[1]["parent_chunk_id"]
        assert max(len(ingestion.TOKEN.findall(c["content"])) for c in chunks) <= 256

    async def unexpected(*args):
        raise AssertionError("Identical structure should be reused")

    monkeypatch.setattr(ingestion, "parse", unexpected)
    duplicate = upload(client, body)
    assert worker.run_one(dsn)
    assert (
        client.get("ingest/documents/" + duplicate["document_id"]).json()["state"]
        == "indexed"
    )
    assert (
        client.post(path + "/reprocess", headers={"fixture-user": "other"}).status_code
        == 404
    )
    result = client.post(path + "/reprocess")
    assert result.status_code == 202
    assert client.post(path + "/reprocess").json() == result.json()
    assert client.get(path + "/preview").json()
    assert worker.run_one(dsn)
    with transaction() as db:
        scope(db, accounts, "owner")
        assert (
            db.execute(
                "select active_generation from knowledge.versions where id=%s", (vid,)
            ).fetchone()["active_generation"]
            != first
        )
        assert db.execute(
            "select count(*) as n from knowledge.chunks where version_id=%s and generation=%s",
            (vid, first),
        ).fetchone()["n"] == len(chunks)
    assert client.get(path + "/structure?generation=" + str(first)).json()[0][
        "generation"
    ] == str(first)
    assert len(client.get(path + "/preview").json()) == len(chunks)
    assert (
        client.get(path + "/structure", headers={"fixture-user": "member"}).status_code
        == 404
    )
    share = {
        "document_id": doc["document_id"],
        "principal_id": str(accounts["member"][1]),
        "enabled": True,
    }
    assert client.put("ingest/access", json=share).is_success
    assert client.get(
        path + "/structure", headers={"fixture-user": "member"}
    ).is_success
    assert client.put("ingest/access", json={**share, "enabled": False}).is_success
    assert (
        client.get(path + "/structure", headers={"fixture-user": "member"}).status_code
        == 404
    )
    other = upload(client, body, user="other")
    assert worker.run_one(dsn)
    # Forced parser failure proves no cross-tenant cache hit.
    assert (
        client.get(
            "ingest/documents/" + other["document_id"],
            headers={"fixture-user": "other"},
        ).json()["state"]
        != "indexed"
    )
    client.post(
        "ingest/jobs/"
        + client.get(
            "ingest/documents/" + other["document_id"],
            headers={"fixture-user": "other"},
        ).json()["versions"][0]["job_id"]
        + "/cancel",
        headers={"fixture-user": "other"},
    )


def test_concurrent_ingestion(library):
    client, dsn = library
    receipts = [
        upload(client, f"Record {i}, sensor PT-503.".encode()) for i in range(4)
    ]
    with ThreadPoolExecutor(max_workers=2) as pool:
        assert all(pool.map(worker.run_one, [dsn] * 4))
    for item in receipts:
        version = client.get("ingest/documents/" + item["document_id"]).json()[
            "versions"
        ][0]
        assert (version["stage"], version["job_state"], version["attempts"]) == (
            "activated",
            "succeeded",
            1,
        )


def distance(a, b):
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        nxt = [i]
        for j, y in enumerate(b, 1):
            nxt.append(min(nxt[-1] + 1, row[j] + 1, row[j - 1] + (x != y)))
        row = nxt
    return row[-1]


@pytest.mark.skipif(
    os.getenv("AXIOS_INGESTION_EVAL") != "1",
    reason="requires local Docker parser image",
)
def test_evaluation(library, accounts, monkeypatch):
    monkeypatch.setenv("ENVIRONMENT","production")
    monkeypatch.setenv("AXIOS_ENABLE_TEXT_UPLOADS","1")
    client, dsn = library
    cases = {
        "shift.txt": ["P-101", "42.5", "TT-204", "18.2", "°C"],
        "service.md": ["Station six", "Inspection", "P-101", "TT-204"],
        "procedure.html": ["Calibration", "TT-204", "P-101", "kPa"],
        "readings.csv": ["P-101", "TT-204", "42.5", "18.2"],
        "inspection.docx": ["Station six", "Inspection", "P-101", "42.5"],
        "handover.pptx": ["Inspection", "Temperature", "P-101", "TT-204"],
        "measurements.xlsx": ["Station six", "P-101", "TT-204", "42.5"],
        "manual.pdf": ["Station six manual", "Calibration", "P-101", "TT-204"],
        "schematic.pdf": ["Station six", "P-101", "PT-202"],
        "scanned-log.pdf": ["Station six inspection", "P-101", "42.5", "kPa"],
        "scan.jpg": ["Station six inspection", "P-101", "42.5", "kPa"],
        "scan.png": ["Station six inspection", "P-101", "42.5", "kPa"],
    }
    measured = []
    documents = []
    for name, fields in cases.items():
        data = (CORPUS / name).read_bytes()
        start = time.perf_counter()
        receipt = upload(client, data, filename=name)
        documents.append(receipt["document_id"])
        assert worker.run_one(dsn)
        elapsed = time.perf_counter() - start
        version = client.get("ingest/documents/" + receipt["document_id"]).json()[
            "versions"
        ][0]
        row = {
            "file": name,
            "bytes": len(data),
            "elapsed_s": round(elapsed, 3),
            "state": version["state"],
            "error": version["error_code"],
        }
        measured.append(row)
        if version["state"] != "indexed":
            continue
        with transaction() as db:
            scope(db, accounts, "owner")
            structure = db.execute(
                "select structure from knowledge.artifacts where version_id=%s",
                (receipt["version_id"],),
            ).fetchone()["structure"]
            chunks = db.execute(
                "select content,start_offset,source_ref,page from knowledge.chunks where version_id=%s order by ordinal",
                (receipt["version_id"],),
            ).fetchall()
        blocks = structure["blocks"]
        if name == "measurements.xlsx":
            assert [sheet["name"] for sheet in structure["sheets"]] == [
                "Measurements",
                "Checklist",
            ]
            row["merged_ranges_correct"] = int(
                "A1:C1" in structure["sheets"][0]["merged_ranges"]
            )
            assert row["merged_ranges_correct"] == 1
        if name == "schematic.pdf":
            ref = next(i for i, b in enumerate(blocks) if b.get("geometry"))
            url = f"ingest/versions/{receipt['version_id']}/figure/{ref}"
            assert client.get(url).headers["content-type"].startswith("image/")
            assert client.get(url, headers={"fixture-user": "other"}).status_code == 404
        text = " ".join(b["text"] for b in blocks)
        normalized = "\n".join(b["text"] for b in blocks)
        row["citation_spans_correct"] = sum(
            normalized[c["start_offset"] : c["start_offset"] + len(c["content"])]
            == c["content"]
            and c["page"] == blocks[c["source_ref"]]["page"]
            for c in chunks
        )
        row.update(
            fields_found=sum(f.casefold() in text.casefold() for f in fields),
            fields_total=len(fields),
            blocks=len(blocks),
            chunks=len(chunks),
            max_chunk_tokens=max(
                len(ingestion.TOKEN.findall(c["content"])) for c in chunks
            ),
            parser=structure["parser"],
            parser_cpu_s=structure.get("cpu_s"),
            parser_peak_rss_mib=round(structure.get("peak_rss_kib", 0) / 1024, 2)
            or None,
            figures=sum(bool(b.get("image")) for b in blocks),
            pages=sorted({b["page"] for b in blocks}),
        )
        if name in (
            "inspection.docx",
            "manual.pdf",
            "measurements.xlsx",
            "readings.csv",
        ):
            # Exact row/column alignment after locating the annotated header.
            expected = [
                ["Asset", "Reading", "Unit"],
                ["P-101", "42.5", "kPa"],
                ["TT-204", "18.2", "°C"],
            ]
            grids = [b["grid"] for b in blocks if "grid" in b]
            row["table_cells_correct"] = max(
                (
                    sum(
                        j < len(candidate) and candidate[j] == value
                        for candidate, ref in zip(grid[i : i + 3], expected)
                        for j, value in enumerate(ref)
                    )
                    for grid in grids
                    for i in range(len(grid))
                ),
                default=0,
            )
            row["table_cells_total"] = 9
        if name in ("scan.png", "scan.jpg", "scanned-log.pdf"):
            observed = " ".join(
                b["text"] for b in blocks if b["kind"] == "ocr"
            ).casefold()
            ref = "Station six inspection Pump P-101 Pressure 42.5 kPa".casefold()
            row.update(
                ocr_character_errors=distance(observed, ref),
                ocr_reference_chars=len(ref),
            )
        print(name, row, flush=True)
    path = os.getenv("AXIOS_EVAL_REPORT")
    if path:
        Path(path).write_text(json.dumps(measured, indent=2), encoding="utf8")
    assert all(
        r["state"] == "indexed" and r["max_chunk_tokens"] <= 256 for r in measured
    ), measured
    assert all(
        r["fields_found"] > 0 and r["citation_spans_correct"] == r["chunks"]
        for r in measured
    )
    assert all(
        r["table_cells_correct"] == 9 for r in measured if "table_cells_correct" in r
    )
    assert next(r for r in measured if r["file"] == "schematic.pdf")["figures"] >= 1
    malformed = upload(client, b"%PDF-1.7 incomplete sample", filename="incomplete.pdf")
    assert worker.run_one(dsn)
    version = client.get("ingest/documents/" + malformed["document_id"]).json()[
        "versions"
    ][0]
    assert (
        version["job_state"] == "failed" and version["error_code"] == "invalid_document"
    )

    for did in documents:
        assert client.patch(
            "ingest/documents/" + did, json={"lifecycle": "deleted"}
        ).is_success
    while worker.run_one(dsn):
        pass


def test_revoked_writer_during_embedding(library, knowledge_db, accounts, monkeypatch):
    client, dsn = library
    rec = upload(client, b"Unique document to test permission revocation PT-529.")
    original = worker.Embeddings.batch
    with psycopg.connect(knowledge_db[0], autocommit=True) as admin:

        def revoke(encoder, texts):
            admin.execute(
                "update organizations.memberships set active=false where principal_id=%s",
                (accounts["owner"][1],),
            )
            return original(encoder, texts)

        monkeypatch.setattr(worker.Embeddings, "batch", revoke)
        try:
            assert worker.run_one(dsn)
            assert admin.execute(
                "select state,stage from knowledge.jobs where version_id=%s",
                (rec["version_id"],),
            ).fetchone() == ("cancelled", "cancelled")
            assert admin.execute(
                "select count(*) from knowledge.chunks where version_id=%s",
                (rec["version_id"],),
            ).fetchone() == (0,)
        finally:
            admin.execute(
                "update organizations.memberships set active=true where principal_id=%s",
                (accounts["owner"][1],),
            )


def test_ollama_contract(monkeypatch):
    import httpx
    from shared.knowledge.embeddings import Embeddings

    model = "engineering:latest"
    digest = "f" * 64
    for key, value in {
        "PROVIDER": "ollama",
        "MODEL": model,
        "DIGEST": digest,
        "URL": "http://inference.invalid",
    }.items():
        monkeypatch.setenv("AXIOS_EMBEDDING_" + key, value)

    def serve(request):
        if request.url.path == "/api/tags":
            return httpx.Response(
                200, json={"models": [{"name": model, "digest": digest}]}
            )
        body = json.loads(request.content)
        assert body["model"] == model and body["truncate"] is False
        return httpx.Response(
            200, json={"embeddings": [[0.5] * 384 for _ in body["input"]]}
        )

    client = httpx.Client
    monkeypatch.setattr(
        httpx, "Client", lambda **kw: client(transport=httpx.MockTransport(serve), **kw)
    )
    encoder = Embeddings()
    assert encoder.model_id == "ollama:" + digest
    assert encoder.batch(["P-101", "TT-204"]) == [[0.5] * 384] * 2
    monkeypatch.setenv("AXIOS_EMBEDDING_DIGEST", "0" * 64)
    with pytest.raises(ValueError):
        Embeddings()


def test_queue_capacity_and_failed_reprocess(
    library, knowledge_db, accounts, monkeypatch
):
    client, dsn = library
    with transaction() as db, db.transaction(force_rollback=True):
        scope(db, accounts, "owner")
        schedule = """select knowledge.complete_upload(knowledge.begin_upload(gen_random_uuid(),null,null,
            'Capacity','private','capacity.txt',1,repeat('a',64),'local','fixture'))"""
        for _ in range(256):
            db.execute(schedule)
        with pytest.raises(psycopg.DatabaseError) as refused, db.transaction():
            db.execute(schedule)
        assert refused.value.sqlstate == "AX529"
    rec = upload(client, b"Preserve prior generation of TT-502.")
    assert worker.run_one(dsn)
    path = "ingest/versions/" + rec["version_id"]
    before = client.get(path + "/preview").json()
    assert before
    job = client.post(path + "/reprocess").json()["job_id"]
    monkeypatch.setattr(ingestion, "profile", lambda: "deliberate-parser-revision")

    async def failed(*args):
        raise ingestion.IngestionError("invalid_document")

    monkeypatch.setattr(ingestion, "parse", failed)
    assert worker.run_one(dsn)
    assert client.get("ingest/jobs/" + job).json()["error_code"] == "invalid_document"
    assert client.get(path + "/preview").json() == before
