"""Creates a new password-protected local cluster. Never connects to an existing database."""
from pathlib import Path
from uuid import uuid4
import secrets
import socket
import subprocess
import sys
import tempfile

import psycopg
from psycopg import sql
import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT), str(ROOT / "gateway")]


@pytest.fixture(scope="session")
def cluster():
    from shared.auth.foundation.store import pool

    with tempfile.TemporaryDirectory(prefix="axios-foundation-") as temp:
        root = Path(temp)
        data = root / "db"
        passwd = secrets.token_hex(24)
        pwfile = root / "bootstrap-password"
        pwfile.write_text(passwd)
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        subprocess.run(
            [
                "initdb",
                "-D",
                data,
                "-U",
                "migrator",
                "-A",
                "scram-sha-256",
                "--pwfile",
                pwfile,
                "--encoding=UTF8",
                "--locale=C",
            ],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        pwfile.unlink()
        ctl = ["pg_ctl", "-D", str(data), "-l", str(root / "postgres.log"), "-w"]
        subprocess.run(ctl + ["-o", f"-h 127.0.0.1 -p {port}", "start"], check=True)
        admin = f"postgresql://migrator:{passwd}@127.0.0.1:{port}"
        try:
            with psycopg.connect(admin + "/postgres", autocommit=True) as db:
                for name in ("clean", "existing"):
                    db.execute(
                        sql.SQL("create database {}").format(sql.Identifier(name))
                    )
            for name in ("clean", "existing"):
                with psycopg.connect(admin + "/" + name, autocommit=True) as db:
                    if name == "existing":
                        db.execute(
                            (ROOT / "supabase_schema.sql").read_text(encoding="utf8")
                        )
                        db.execute(
                            """insert into public.organizational_users(user_id,email,hashed_password,full_name)
                            values('old-id','matching@example.test','fixture','Fixture')"""
                        )
                        db.execute(
                            """insert into public.evolution_accounts(session_id,demo_email,expires_at)
                            values('evo_preview','matching@example.test',now())"""
                        )
                        db.execute(
                            """insert into public.demo_requests(id,first_name,last_name,email,company)
                            values('intake','First','Last','form@example.test','Fixture')"""
                        )
                    for migration in sorted(
                        (ROOT / "database/migrations").glob("003_*.sql")
                    ):
                        db.execute(migration.read_text(encoding="utf8"))
                    if name == "existing":
                        for table in (
                            "evolution_accounts",
                            "organizational_users",
                            "demo_requests",
                        ):
                            assert db.execute(
                                sql.SQL("select count(*) from public.{}").format(
                                    sql.Identifier(table)
                                )
                            ).fetchone() == (1,)
                        assert db.execute(
                            "select count(*) from identity.principals"
                        ).fetchone() == (0,)
            with psycopg.connect(admin + "/clean", autocommit=True) as db:
                db.execute(
                    sql.SQL(
                        "create role runtime_fixture login password {} in role axios_runtime"
                    ).format(sql.Literal(passwd))
                )
            runtime = f"postgresql://runtime_fixture:{passwd}@127.0.0.1:{port}/clean"
            with pytest.MonkeyPatch.context() as env:
                env.setenv("AXIOS_RUNTIME_DSN", runtime)
                yield admin + "/clean", runtime, ctl
        finally:
            if pool.cache_info().currsize:
                pool().close()
                pool.cache_clear()
            subprocess.run(ctl + ["-m", "fast", "stop"], check=True)


@pytest.fixture(scope="session")
def accounts(cluster):
    from shared.auth.foundation.provider import Session
    from shared.auth.foundation.store import context, transaction
    from datetime import datetime, timedelta, timezone

    users = {}
    for name, realm in (
        ("owner", "organizational"),
        ("other", "organizational"),
        ("admin", "organizational"),
        ("member", "organizational"),
        ("viewer", "organizational"),
        ("personal", "evaluation"),
        ("second", "evaluation"),
    ):
        expiry = datetime.now(timezone.utc) + timedelta(hours=1)
        subject = "same-subject" if name in ("owner", "personal") else name
        email = (
            "matching@example.test"
            if name in ("owner", "personal")
            else name + "@example.test"
        )
        session = Session(
            realm,
            "https://fixture.invalid",
            subject,
            "sid-" + name,
            int(expiry.timestamp()),
        )
        with transaction() as db:
            args = (realm, session.issuer, subject, email, session.sid, expiry)
            principal = db.execute(
                "select identity.bind_session(%s,%s,%s,%s,%s,%s) as p", args
            ).fetchone()["p"]
            assert (
                db.execute(
                    "select identity.bind_session(%s,%s,%s,%s,%s,%s) as p", args
                ).fetchone()["p"]
                == principal
            )
            if name in ("owner", "other"):
                db.execute("select organizations.provision(%s,%s)", (name, uuid4()))
        users[name] = (session, principal)
    for role in ("admin", "member", "viewer"):
        with transaction() as db:
            context(db, users["owner"][0])
            db.execute(
                "select organizations.invite(%s,%s,%s)",
                (role + "@example.test", role, role),
            )
        with transaction() as db:
            context(db, users[role][0], require_tenant=False)
            db.execute("select organizations.accept_invitation(%s)", (role,))
    return users


@pytest.fixture(scope="session")
def knowledge_db(cluster, accounts):
    for name in ("clean", "existing"):
        with psycopg.connect(cluster[0].rsplit("/",1)[0]+"/"+name, autocommit=True) as db:
            for sql in sorted((ROOT / "database/migrations").glob("00[4568]_*.sql")):
                db.execute(sql.read_text(encoding="utf8"))
    return cluster


