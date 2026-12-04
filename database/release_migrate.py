"""Apply a reviewed migration prefix to a new or already tracked release database."""

import argparse
from hashlib import sha256
import os
from pathlib import Path
import re

import psycopg

MIGRATIONS = Path(__file__).with_name("migrations")


def apply(db, through):
    paths = sorted(MIGRATIONS.glob("*.sql"))
    names = [path.name for path in paths]
    if through not in names:
        raise ValueError("Choose an existing migration filename")
    if not db.execute("select pg_try_advisory_lock(88512012)").fetchone()[0]:
        raise RuntimeError("Another migrator is active")
    if not db.execute("select to_regclass('release_migrations.history')").fetchone()[0]:
        if db.execute("select to_regnamespace('identity')").fetchone()[0]:
            raise RuntimeError("Existing database requires reviewed migration-ledger adoption")
        with db.transaction():
            db.execute("create schema release_migrations")
            db.execute("revoke all on schema release_migrations from public")
            db.execute("""create table release_migrations.history(
                name text primary key, checksum text not null, applied_at timestamptz not null default now())""")
    known = dict(db.execute("select name, checksum from release_migrations.history").fetchall())
    if set(known) - set(names):
        raise RuntimeError("Database has migrations absent from this release")
    for path in paths:
        checksum = sha256(path.read_text(encoding="utf-8-sig").encode()).hexdigest()
        if path.name in known and checksum != known[path.name]:
            raise RuntimeError("Previously applied migration changed: " + path.name)
    prefix = paths[: names.index(through) + 1]
    if list(sorted(known)) != names[:len(known)]:
        raise RuntimeError("Database migration history has a gap")
    if len(known) > len(prefix):
        raise RuntimeError("Requested target is behind the deployed schema")
    for path in prefix:
        if path.name in known:
            continue
        script = path.read_text(encoding="utf-8-sig")
        body, begin = re.subn(r"(?mi)^BEGIN;[ \t]*\r?$", "", script, count=1)
        body, end = re.subn(r"(?i)COMMIT;\s*\Z", "", body, count=1)
        if not begin or not end:
            raise RuntimeError("Unrecognized migration transaction wrapper: " + path.name)
        with db.transaction():
            db.execute("set local lock_timeout = '5s'")
            db.execute("set local statement_timeout = '15min'")
            db.execute(body)
            db.execute("insert into release_migrations.history(name,checksum) values(%s,%s)",
                       (path.name, sha256(script.encode()).hexdigest()))
        print("Applied", path.name, flush=True)
    print("Schema verified through", through, flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--through", required=True)
    args = parser.parse_args()
    with psycopg.connect(os.environ["AXIOS_MIGRATION_DSN"], autocommit=True, connect_timeout=5) as connection:
        apply(connection, args.through)
