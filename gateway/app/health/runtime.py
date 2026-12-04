"""Probe the restricted database and the Redis admission store."""

import asyncio
import os

import psycopg
from fastapi import APIRouter, HTTPException, Request
from psycopg.rows import dict_row
from redis import RedisError
from redis.asyncio import Redis
from starlette.responses import JSONResponse

from shared.auth.foundation.store import RESTRICTED_LOGIN_SQL

router = APIRouter(include_in_schema=False)


def queue_stats():
    monitor = os.getenv("AXIOS_KNOWLEDGE_MONITOR_DSN")
    if not monitor:
        return None
    try:
        with psycopg.connect(monitor, connect_timeout=2, options="-c statement_timeout=2000") as db:
            safe = db.execute(
                """select not (rolsuper or rolbypassrls or rolcreaterole or rolcreatedb)
                and pg_has_role(current_user,'axios_knowledge_monitor','member')
                and not exists(select from pg_roles elevated
                    where (elevated.rolsuper or elevated.rolbypassrls or elevated.rolcreaterole or elevated.rolcreatedb
                    or elevated.rolname in ('axios_runtime','axios_index_worker','axios_graph_worker','pg_read_all_data','pg_write_all_data','pg_execute_server_program'))
                    and pg_has_role(current_user,elevated.oid,'member'))
                and not pg_has_role(current_user,(select nspowner from pg_namespace where nspname='knowledge'),'member')
                from pg_roles where rolname=current_user"""
            ).fetchone()
            if not safe or not safe[0]:
                raise HTTPException(503, "Restricted monitoring login required")
            return db.execute("select knowledge.queue_health()").fetchone()[0]
    except psycopg.Error:
        raise HTTPException(503, "Queue monitoring unavailable") from None


@router.get("/livez")
def live():
    return {"status": "alive"}


async def dependencies_ready():
    dsn = os.getenv("AXIOS_RUNTIME_DSN")
    redis_url = os.getenv("AXIOS_REDIS_URL")
    if not dsn or not redis_url:
        return False
    try:
        async with asyncio.timeout(2.5):
            async with await psycopg.AsyncConnection.connect(
                dsn, autocommit=True, row_factory=dict_row, connect_timeout=2
            ) as db:
                role = await (await db.execute(RESTRICTED_LOGIN_SQL)).fetchone()
                if not role or not role["safe"]:
                    return False
                schema = await (await db.execute(
                    "select to_regprocedure('notify.ticket_status_event()') is not null as migrated"
                )).fetchone()
                if not schema or not schema["migrated"]:
                    return False
            async with Redis.from_url(
                redis_url, socket_connect_timeout=1, socket_timeout=1
            ) as redis:
                return bool(await redis.ping())
    except (RedisError, psycopg.Error, TimeoutError, ValueError):
        return False


@router.get("/readyz")
async def ready(request: Request):
    probe = getattr(request.app.state, "readiness_probe", None)
    if probe is None or probe.done():
        probe = asyncio.create_task(dependencies_ready())
        request.app.state.readiness_probe = probe
    # Keep one probe in flight, even if an upstream needs time to cancel I/O.
    done, _ = await asyncio.wait({probe}, timeout=2.5)
    if done and probe.result():
        return {"status": "ready"}
    return JSONResponse({"status": "unavailable"}, 503)
