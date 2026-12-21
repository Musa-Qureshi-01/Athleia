"""Railway staging DB job. Env: AXIOS_MIGRATION_DSN, AXIOS_GATEWAY_DB_PASSWORD. Never prints secrets."""
import os
import sys
from pathlib import Path

import psycopg
from psycopg import sql

sys.path.insert(0, "/opt/axios")
from database.release_migrate import apply  # noqa: E402
from shared.auth.foundation.store import RESTRICTED_LOGIN_SQL  # noqa: E402

LOGIN = "axios_gateway"
through = sorted(p.name for p in Path("database/migrations").glob("*.sql"))[-1]

with psycopg.connect(os.environ["AXIOS_MIGRATION_DSN"], autocommit=True, connect_timeout=10) as db:
    try:
        db.execute("create extension if not exists vector")
        print("pgvector enabled")
    except psycopg.Error as exc:
        print("pgvector NOT available on this image:", exc.diag.message_primary)
    apply(db, through)
    password = os.environ["AXIOS_GATEWAY_DB_PASSWORD"]
    if not db.execute("select 1 from pg_roles where rolname=%s", (LOGIN,)).fetchone():
        db.execute(sql.SQL("create role {} login nosuperuser nobypassrls nocreatedb nocreaterole").format(sql.Identifier(LOGIN)))
    db.execute(sql.SQL("alter role {} password {}").format(sql.Identifier(LOGIN), sql.Literal(password)))
    db.execute(sql.SQL("grant axios_runtime to {}").format(sql.Identifier(LOGIN)))
    print("login role provisioned")

dsn = os.environ["AXIOS_MIGRATION_DSN"]
with psycopg.connect(dsn, connect_timeout=10) as db:
    host_params = psycopg.conninfo.conninfo_to_dict(dsn)
host_params.update(user=LOGIN, password=password)
with psycopg.connect(**host_params, connect_timeout=10) as rt:
    assert rt.execute(RESTRICTED_LOGIN_SQL).fetchone()[0] is True, "runtime login is not restricted"
    rls = rt.execute("select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace "
                     "where c.relrowsecurity and n.nspname in ('identity','organizations','access')").fetchone()[0]
    assert rls > 0, "no RLS tables"
    print("runtime login restricted; RLS tables:", rls)
