"""Transaction boundaries shared by the gateway and Organizational Service."""

import os
from contextlib import contextmanager
from functools import lru_cache
from uuid import UUID, uuid4

from fastapi import HTTPException
import psycopg
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool, PoolTimeout
from shared.telemetry import span


RESTRICTED_LOGIN_SQL = """
SELECT current_user=session_user AND pg_has_role(current_user,'axios_runtime','member')
  AND NOT EXISTS (SELECT FROM pg_roles elevated WHERE
    (elevated.rolsuper OR elevated.rolbypassrls OR elevated.rolcreaterole OR elevated.rolcreatedb
     OR elevated.rolname IN ('axios_index_worker','axios_graph_worker','axios_knowledge_monitor','pg_read_all_data','pg_write_all_data',
        'pg_execute_server_program','pg_read_server_files','pg_write_server_files'))
    AND pg_has_role(current_user,elevated.oid,'member'))
  AND NOT EXISTS (SELECT FROM pg_namespace WHERE nspname IN
    ('identity','organizations','consumer','access','tenancy','governance','knowledge','assets','assets_006a_saved','graph','intake',
     'maintenance','compliance','telemetry','maintenance_task09_saved','compliance_task09_saved','telemetry_task09_saved','integrations','voice','issues','notify')
    AND pg_has_role(current_user,nspowner,'member')) AS safe
FROM pg_roles WHERE rolname=current_user
"""

# Keep the privilege check live on each checkout and bind the audit ID in the
# same round trip. The transaction rolls back on either check or request failure.
REQUEST_CONTEXT_SQL = (
    "select checked.safe, set_config('axios.request',%s,true) "
    "from (" + RESTRICTED_LOGIN_SQL + ") as checked"
)


@lru_cache
def pool():
    dsn = os.getenv("AXIOS_RUNTIME_DSN")
    if not dsn:
        raise HTTPException(503, "Foundation database is unavailable")
    return ConnectionPool(
        dsn,
        open=True,
        min_size=0,
        max_size=int(os.getenv("AXIOS_DB_POOL_MAX", "12")),
        timeout=4,
        kwargs={"row_factory": dict_row, "connect_timeout": 4},
    )


@contextmanager
def transaction(request_id=None):
    try:
        with span("database.runtime_transaction"), pool().connection() as db, db.transaction():
            # Reject elevated session users even when SET ROLE could hide their privileges.
            flags = db.execute(REQUEST_CONTEXT_SQL, (str(request_id or uuid4()),)).fetchone()
            if not flags or not flags["safe"]:
                raise HTTPException(503, "Restricted database login required")
            yield db
    except (
        PoolTimeout,
        psycopg.OperationalError,
        psycopg.ProgrammingError,
        psycopg.DatabaseError,
    ) as exc:
        code = getattr(exc, "sqlstate", "")
        if code == "42501":
            raise HTTPException(403, "Access denied") from None
        if code == "AX529":
            raise HTTPException(429, "Tenant ingestion queue is full", headers={"Retry-After": "15"}) from None
        if code == "AX429":
            raise HTTPException(429, "Query allowance exhausted") from None
        if code == "AX409" or (code and code.startswith("23")):
            raise HTTPException(409, "Operation conflicts with current state") from None
        raise HTTPException(503, "Foundation database unavailable") from None


def set_actor(db, session):
    actor = db.execute(
        """with actor as materialized (select identity.session_actor(%s,%s,%s,%s) as id)
        select id, set_config('axios.principal',id::text,true) from actor where id is not null""",
        (session.realm, session.issuer, session.subject, session.sid),
    ).fetchone()
    if not actor:
        raise HTTPException(401, "Session is inactive")
    return actor["id"]


def context(db, session, selector=None, *, require_tenant=True, workspace_id=None):
    actor = set_actor(db, session)
    choices = db.execute(
        "select * from tenancy.available() order by tenant_id"
    ).fetchall()
    if selector:
        try:
            selector = UUID(str(selector))
        except ValueError:
            raise HTTPException(400, "Invalid workspace selection") from None
        selected = next((x for x in choices if x["tenant_id"] == selector), None)
        if not selected:
            raise HTTPException(403, "Workspace access denied")
    else:
        selected = choices[0] if choices else None
    if not selected and require_tenant:
        raise HTTPException(403, "Workspace membership required")
    result = {
        "user_id": actor,
        "realm": session.realm,
        "session_valid": True,
        "memberships": choices,
        "permissions": [],
        "applications": [],
        "tenant_id": None,
    }
    email_query = "select email from identity.principals"
    if selected:
        if workspace_id is not None:
            try:
                workspace_id = UUID(str(workspace_id))
            except ValueError:
                raise HTTPException(400, "Invalid workspace") from None
        # PostgreSQL executes these statements in order in the current transaction.
        # Keep the tenant binding ahead of RLS reads while avoiding separate round trips.
        with db.pipeline():
            email = db.execute(email_query)
            db.execute(
                "select set_config('axios.tenant',%s,true)", (str(selected["tenant_id"]),)
            )
            workspace_cursor = db.execute(
                """select id,name,governance.remaining() as remaining,
              array(select permission from access.role_permissions where role=%s) as permissions,
              array(select application from access.application_entitlements) as applications
              from tenancy.workspaces where (%s::uuid is null or id=%s)
              order by created_at,id limit 1""",
                (selected["role"], workspace_id, workspace_id),
            )
        workspace = workspace_cursor.fetchone()
        if not workspace:
            raise HTTPException(403, "Workspace access denied")
        perms = (
            ["workspace.read", "account.manage", "documents.upload", "query.run"]
            if selected["account_id"]
            else workspace["permissions"]
        )
        result.update(
            selected,
            workspace_id=workspace["id"],
            organization=workspace["name"],
            permissions=perms,
            queries_remaining=workspace["remaining"],
            applications=workspace["applications"],
        )
    else:
        email = db.execute(email_query)
    result["email"] = email.fetchone()["email"]
    return result


def scoped(db, request, require_tenant=True):
    return context(
        db,
        request.state.session,
        request.headers.get("x-workspace-selection"),
        require_tenant=require_tenant,
        workspace_id=request.headers.get("x-axios-workspace"),
    )
