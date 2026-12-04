"""Consume the transactional document projection queue with a dedicated PostgreSQL credential."""

import logging
import os
import time
import psycopg
from .engine import project
from .store import initialize, write


def run_one(dsn):
    with psycopg.connect(dsn, autocommit=True, connect_timeout=4) as db:
        safe = db.execute(
            """select pg_has_role(current_user,'axios_graph_worker','member') and not exists
            (select from pg_roles r where (r.rolsuper or r.rolbypassrls or r.rolcreaterole or r.rolcreatedb
            or r.rolname in ('axios_runtime','axios_index_worker','pg_read_all_data','pg_write_all_data',
            'pg_read_server_files','pg_write_server_files','pg_execute_server_program'))
            and pg_has_role(current_user,r.oid,'member')) and not exists(select from pg_namespace
            where nspname in ('identity','organizations','access','tenancy','consumer','governance','knowledge','assets','graph')
            and pg_has_role(current_user,nspowner,'member'))"""
        ).fetchone()[0]
        if not safe:
            raise RuntimeError("Restricted graph worker login required")
        key = db.execute("select * from graph.claim()").fetchone()
        if not key:
            return False
        try:
            snapshot = db.execute("select graph.snapshot(%s,%s,%s)", key).fetchone()[0]
            if snapshot is not None:
                last = time.monotonic()

                def heartbeat():
                    nonlocal last
                    if time.monotonic() - last > 30:
                        if not db.execute(
                            "select graph.renew(%s,%s,%s)", key
                        ).fetchone()[0]:
                            raise RuntimeError("Graph projection lease changed")
                        last = time.monotonic()

                facts = project(
                    snapshot, os.getenv("AXIOS_GRAPH_OLLAMA_MODEL"), heartbeat
                )
                heartbeat()
                write(snapshot, facts)
        except Exception:
            db.execute("select graph.complete(%s,%s,%s,false)", key)
            raise
        db.execute("select graph.complete(%s,%s,%s,true)", key)
        return True


def serve(stop):
    os.environ.setdefault("GRAPHIFY_API_TIMEOUT", "60")
    os.environ.setdefault("GRAPHIFY_MAX_RETRIES", "0")
    ready = False
    while not stop.is_set():
        try:
            if not ready:
                initialize()
                ready = True
            if not run_one(os.environ["AXIOS_GRAPH_DSN"]):
                stop.wait(1)
        except Exception as exc:
            logging.getLogger(__name__).warning(
                "graph_sync_delayed error_type=%s", type(exc).__name__
            )
            ready = False
            stop.wait(3)
