"""Run with python -m shared.knowledge.worker using a dedicated worker LOGIN."""

import asyncio
from concurrent.futures import FIRST_EXCEPTION, ThreadPoolExecutor, wait
from hashlib import sha256
from pathlib import Path
import logging
import os
import signal
from threading import Event
import time

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from shared.workspace_services import delivery
from shared.telemetry import span, start

from . import ingestion, objects
from .embeddings import Embeddings

log = logging.getLogger("axios.index")


def index(db, job):
    key = job["job_id"], job["token"]

    def stage(value):
        row = db.execute(
            "select knowledge.worker_stage(%s,%s,%s) as filename", (*key, value)
        ).fetchone()
        if not row["filename"]:
            raise ingestion.LeaseLost()
        return row["filename"]

    filename = stage("validation")
    try:
        data = objects.read(job)
    except Exception as exc:
        raise ingestion.IngestionError("storage_unavailable") from exc
    profile = ingestion.profile()
    structure = db.execute(
        "select knowledge.reuse_structure(%s,%s,%s) as body", (*key, profile)
    ).fetchone()["body"]
    if structure is None:
        structure = asyncio.run(
            ingestion.parse(data, Path(filename).suffix.lower()[1:], stage)
        )
    stage("chunking")
    parts = ingestion.chunk(structure)
    stage("embedding")
    try:
        encoder = Embeddings()
    except Exception as exc:
        raise ingestion.IngestionError("embedding_unavailable") from exc
    for i in range(0, len(parts), 32):
        stage("embedding")
        group = parts[i : i + 32]
        by_hash = {sha256(p["text"].encode()).hexdigest(): p["text"] for p in group}
        known = {
            r["digest"]: r["vector"]
            for r in db.execute(
                "select * from knowledge.reuse_vectors(%s,%s,%s,%s)",
                (*key, encoder.model_id, list(by_hash)),
            )
        }
        missing = [h for h in by_hash if h not in known]
        if missing:
            try:
                known.update(
                    zip(
                        missing,
                        encoder.batch([by_hash[h] for h in missing]),
                        strict=True,
                    )
                )
            except Exception as exc:
                raise ingestion.IngestionError("embedding_unavailable") from exc
        for part in group:
            part["vector"] = known[sha256(part["text"].encode()).hexdigest()]
    stage("indexing")
    return db.execute(
        "select knowledge.publish(%s,%s,%s,%s,%s,%s,%s) as ok",
        (
            *key,
            Jsonb(parts),
            Jsonb(structure),
            profile,
            encoder.model_id,
            encoder.provider,
        ),
    ).fetchone()["ok"]


def check_role(db):
    role = db.execute(
        """select not (rolsuper or rolbypassrls or rolcreaterole or rolcreatedb)
          and pg_has_role(current_user,'axios_index_worker','member')
          and not pg_has_role(current_user,'axios_runtime','member')
          and not exists (select from pg_roles elevated where
            (elevated.rolsuper or elevated.rolbypassrls or elevated.rolcreaterole or elevated.rolcreatedb
              or elevated.rolname in ('pg_read_all_data','pg_write_all_data','pg_execute_server_program','pg_read_server_files','pg_write_server_files'))
            and pg_has_role(current_user,elevated.oid,'member'))
          and not exists(select from pg_namespace where nspname in ('knowledge','assets','assets_006a_saved','voice','notify') and pg_has_role(current_user,nspowner,'member'))
          as safe from pg_roles where rolname=current_user"""
    ).fetchone()
    if not role or not role["safe"]:
        raise RuntimeError("Restricted worker login required")


def run_one(dsn, prune_voice=False):
    with psycopg.connect(dsn, autocommit=True, row_factory=dict_row) as db:
        check_role(db)
        if (
            prune_voice
            and db.execute(
                "select to_regprocedure('voice.prune(integer)') is not null as installed"
            ).fetchone()["installed"]
        ):
            db.execute("select voice.prune(20)")
        job = db.execute("select * from knowledge.claim()").fetchone()
        if not job:
            return False
        start = time.monotonic()
        try:
            if job["operation"] == "purge":
                objects.remove(job)
                accepted = db.execute(
                    "select knowledge.finish(%s,%s,'[]') as ok",
                    (job["job_id"], job["token"]),
                ).fetchone()["ok"]
            else:
                accepted = index(db, job)
            log.info(
                "job_end id=%s operation=%s accepted=%s duration_ms=%d",
                job["job_id"],
                job["operation"],
                accepted,
                (time.monotonic() - start) * 1000,
            )
        except ingestion.LeaseLost:
            log.info("lease_lost id=%s", job["job_id"])
        except Exception as exc:
            reason = (
                str(exc)
                if isinstance(exc, ingestion.IngestionError)
                else "processing_error"
            )
            terminal = reason in {
                "invalid_document",
                "resource_limit",
                "empty_document",
            }
            db.execute(
                "select knowledge.ingestion_failure(%s,%s,%s,%s)",
                (job["job_id"], job["token"], reason, terminal),
            )
            log.warning(
                "job_failed id=%s reason=%s type=%s",
                job["job_id"],
                reason,
                type(exc).__name__,
            )
        return True


def poll(dsn, stop):
    next_prune = 0
    while not stop.is_set():
        try:
            prune_voice = time.monotonic() >= next_prune
            if prune_voice:
                next_prune = time.monotonic() + 60
            with span("index.poll"):
                processed = run_one(dsn, prune_voice=prune_voice)
            if not processed:
                stop.wait(1)
        except psycopg.Error as exc:
            log.warning("worker_database_error type=%s", type(exc).__name__)
            stop.wait(3)


def main():
    logging.basicConfig(level=logging.INFO)
    concurrency = int(os.getenv("AXIOS_INDEX_CONCURRENCY", "1"))
    if not 1 <= concurrency <= 8:
        raise ValueError("AXIOS_INDEX_CONCURRENCY must be 1 to 8")
    dsn = os.environ["AXIOS_WORKER_DSN"]
    email_enabled = os.getenv("AXIOS_NOTIFICATION_EMAIL_ENABLED") == "1"
    if email_enabled and not all(
        os.getenv(key) for key in ("AXIOS_SMTP_HOST", "AXIOS_SMTP_FROM")
    ):
        raise ValueError("Email delivery requires AXIOS_SMTP_HOST and AXIOS_SMTP_FROM")
    stop = Event()
    signal.signal(signal.SIGINT, lambda *_: stop.set())
    signal.signal(signal.SIGTERM, lambda *_: stop.set())
    tracing = start("axios-index-worker")
    try:
        with ThreadPoolExecutor(max_workers=concurrency + int(email_enabled)) as workers:
            jobs = [workers.submit(poll, dsn, stop) for _ in range(concurrency)]
            if email_enabled:
                jobs.append(workers.submit(delivery.poll, dsn, check_role, stop))
            try:
                done, _ = wait(jobs, return_when=FIRST_EXCEPTION)
                for job in done:
                    job.result()
            finally:
                stop.set()
    finally:
        stop.set()
        if tracing:
            tracing.shutdown()


if __name__ == "__main__":
    main()
