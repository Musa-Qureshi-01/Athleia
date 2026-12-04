"""Exercise the deployed roles and migrate a populated Task 05 database in both directions."""

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import os
import subprocess
from uuid import uuid4

import psycopg
from psycopg import sql
import pytest

from shared.auth.foundation.store import transaction
from shared.knowledge import worker
from test_knowledge import scope
from test_knowledge_flow import library, upload

ROOT = Path(__file__).resolve().parents[2]


def migrate(db, direction):
    files = sorted(
        (ROOT / "database" / direction).glob("006_*.sql"),
        reverse=direction == "rollback",
    )
    assert len(files) == 2
    for file in files:
        db.execute(file.read_text(encoding="utf8"))


def test_reviewed_asset_identity(library, accounts, knowledge_db):
    client, dsn = library

    def mention(user, tag):
        receipt = upload(client, f"Inspect equipment {tag}.".encode(), user=user)
        assert worker.run_one(dsn)
        url = f"ingest/versions/{receipt['version_id']}/identifiers"
        rows = client.get(url, headers={"fixture-user": user}).json()
        assert len(rows) == 1 and rows[0]["asset_id"] is None
        return receipt, url, "ingest/entities/" + rows[0]["entity_id"] + "/asset"

    first, listing, path = mention("owner", "P-901")
    second, _, path2 = mention("owner", "P-902")
    personal, _, path3 = mention("personal", "P-901")
    body = {"site_key": "north", "asset_key": "pump-001"}

    def assign(path, user="owner", values=None):
        return client.put(path, json=values or body, headers={"fixture-user": user})

    with ThreadPoolExecutor(max_workers=4) as pool:
        responses = list(pool.map(assign, [path, path2, path, path2]))
    assert all(r.is_success for r in responses), [r.text for r in responses]
    common = {r.json()["asset_id"] for r in responses}
    assert len(common) == 1
    asset = common.pop()
    foreign = assign(path3, "personal").json()["asset_id"]
    assert foreign != asset
    with psycopg.connect(knowledge_db[0], autocommit=True) as admin:
        with pytest.raises(psycopg.errors.ForeignKeyViolation):
            admin.execute(
                "update assets.mentions set asset_id=%s where asset_id=%s",
                (foreign, asset),
            )
    assert assign(path, values={**body, "site_key": "south"}).status_code == 409
    assert client.get(listing).json()[0]["asset_id"] == asset
    for user in ("other", "personal", "member"):
        assert client.get(listing, headers={"fixture-user": user}).json() == []
        assert assign(path, user).status_code == 403
    grant = {
        "document_id": first["document_id"],
        "principal_id": str(accounts["member"][1]),
    }
    assert client.put("ingest/access", json={**grant, "enabled": True}).is_success
    assert (
        client.get(listing, headers={"fixture-user": "member"}).json()[0]["asset_id"]
        == asset
    )
    assert assign(path, "member").status_code == 403
    assert client.put("ingest/access", json={**grant, "enabled": False}).is_success
    with transaction() as db:
        scope(db, accounts, "member")
        assert not db.execute(
            "select id from assets.registry where id=%s", (asset,)
        ).fetchall()
        assert not db.execute(
            "select entity_id from assets.mentions where asset_id=%s", (asset,)
        ).fetchall()
    assert client.post(
        f"ingest/versions/{first['version_id']}/reprocess"
    ).is_success and worker.run_one(dsn)
    assert assign(path).status_code == 403
    new = client.get(listing).json()[0]
    assert new["asset_id"] is None
    assert (
        assign(f"ingest/entities/{new['entity_id']}/asset").json()["asset_id"] == asset
    )
    for receipt, user in ((first, "owner"), (second, "owner"), (personal, "personal")):
        assert client.patch(
            "ingest/documents/" + receipt["document_id"],
            json={"lifecycle": "deleted"},
            headers={"fixture-user": user},
        ).is_success
        assert worker.run_one(dsn)
    with transaction() as db:
        scope(db, accounts, "owner")
        assert not db.execute(
            "select id from assets.registry where id=%s", (asset,)
        ).fetchall()
    with psycopg.connect(dsn) as db:
        assert not db.execute(
            "select has_schema_privilege(current_user,'assets','USAGE')"
        ).fetchone()[0]


def test_private_history_policy(knowledge_db, accounts):
    with transaction() as db:
        owner = scope(db, accounts, "owner")
        chat = db.execute(
            """insert into knowledge.conversations(tenant_id,workspace_id,owner_id,title)
               values(%s,%s,%s,'handover') returning id""",
            (owner["tenant_id"], owner["workspace_id"], owner["user_id"]),
        ).fetchone()["id"]
    query = "select id from knowledge.conversations where id=%s"
    for user in ("owner", "member", "other", "personal"):
        with transaction() as db:
            scope(db, accounts, user)
            assert bool(db.execute(query, (chat,)).fetchall()) == (user == "owner")
    with transaction() as db:
        scope(db, accounts, "owner")
        db.execute("select set_config('axios.workspace',%s,true)", (str(uuid4()),))
        assert not db.execute(query, (chat,)).fetchall()
    with transaction() as db:
        scope(db, accounts, "owner")
        db.execute("select knowledge.archive_chat(%s)", (chat,))
        assert not db.execute(query, (chat,)).fetchall()


def test_populated_upgrade_rollback_and_restore(knowledge_db, tmp_path):
    base = knowledge_db[0].rsplit("/", 1)[0]
    name = "upgrade_" + uuid4().hex
    restored = "restore_" + uuid4().hex
    with psycopg.connect(base + "/postgres", autocommit=True) as admin:
        pg_env = {
            **os.environ,
            "PGHOST": admin.info.host,
            "PGPORT": str(admin.info.port),
            "PGUSER": admin.info.user,
            "PGPASSWORD": admin.info.password,
        }
        admin.execute(
            sql.SQL("create database {} template existing").format(sql.Identifier(name))
        )
        admin.execute(sql.SQL("create database {}").format(sql.Identifier(restored)))
    with psycopg.connect(base + "/" + name, autocommit=True) as db:
        migrate(db, "rollback")
        db.execute("select set_config('axios.request',%s,false)", (str(uuid4()),))
        who = db.execute(
            """select identity.bind_session('evaluation','https://fixture.invalid','historical',
                   'up@example.test','upgrade',now()+interval '1 day')"""
        ).fetchone()[0]
        tenant, space = db.execute(
            "select tenant_id,id from tenancy.workspaces"
        ).fetchone()
        db.execute(
            "select set_config('axios.principal',%s,false),set_config('axios.tenant',%s,false),set_config('axios.workspace',%s,false),set_config('axios.request',%s,false)",
            tuple(map(str, (who, tenant, space, uuid4()))),
        )
        version = db.execute(
            "select knowledge.begin_upload(%s,null,null,'Drawing','private','pump.txt',4,%s,'local','fixture')",
            (uuid4(), "a" * 64),
        ).fetchone()[0]
        old, active = uuid4(), uuid4()
        chunks = []
        for gen in (old, active):
            chunks.append(
                db.execute(
                    """insert into knowledge.chunks(tenant_id,workspace_id,version_id,generation,ordinal,page,start_offset,content,section,identifiers,model_id,embedding)
                values(%s,%s,%s,%s,0,1,0,'P-701','Manual',array['P-701'],'axios-hash-v1',array_fill(0::real,array[384])) returning id""",
                    (tenant, space, version, gen),
                ).fetchone()[0]
            )
        db.execute(
            "update knowledge.versions set state='indexed',active_generation=%s where id=%s",
            (active, version),
        )
        db.execute("update knowledge.documents set active_version=%s", (version,))
        entity = db.execute(
            "insert into knowledge.entities(tenant_id,workspace_id,evidence,kind,name) values(%s,%s,%s,'identifier','P-701') returning id",
            (tenant, space, chunks[1]),
        ).fetchone()[0]
        stmt = """insert into knowledge.artifacts(tenant_id,workspace_id,version_id,chunk_id,generation,kind,profile,media_type,bytes,sha256)
            values(%s,%s,%s,%s,%s,'source-structure','fixture','application/json',2,%s) returning id"""
        # Old releases allowed this mismatched reference. Upgrade must stop without rewriting it.
        wrong = db.execute(
            stmt, (tenant, space, version, chunks[0], active, "b" * 64)
        ).fetchone()[0]
        with pytest.raises(psycopg.errors.ForeignKeyViolation):
            migrate(db, "migrations")
        db.execute("rollback")
        assert db.execute(
            "select to_regclass('knowledge.live_passages')"
        ).fetchone() == (None,)
        db.execute(
            "update knowledge.artifacts set generation=%s where id=%s", (old, wrong)
        )
        migrate(db, "migrations")
        assert db.execute("select id from knowledge.live_passages").fetchall() == [
            (chunks[1],)
        ]
        with pytest.raises(psycopg.errors.ForeignKeyViolation):
            db.execute(stmt, (tenant, space, version, chunks[0], active, "b" * 64))
        with pytest.raises(psycopg.errors.CheckViolation):
            db.execute(
                "update knowledge.versions set sha256=repeat('c',64) where id=%s",
                (version,),
            )
        with pytest.raises(psycopg.errors.CheckViolation):
            db.execute(
                "insert into knowledge.jobs(tenant_id,workspace_id,version_id,operation,state) values(%s,%s,%s,'index','running')",
                (tenant, space, version),
            )
        canonical = db.execute(
            "select assets.resolve_mention(%s,'site-a','pump-701')", (entity,)
        ).fetchone()[0]
        for role in ("axios_runtime", "axios_index_worker"):
            assert db.execute(
                "select has_table_privilege(%s,'assets.registry','INSERT,UPDATE,DELETE')",
                (role,),
            ).fetchone() == (False,)
        migrate(db, "rollback")
        assert db.execute(
            "select to_regclass('assets.registry'),has_schema_privilege('axios_runtime','assets_006a_saved','usage')"
        ).fetchone() == (None, False)
        assert db.execute("select id from assets_006a_saved.registry").fetchone() == (
            canonical,
        )
        migrate(db, "migrations")
        assert (
            db.execute(
                "select assets.resolve_mention(%s,'site-a','pump-701')", (entity,)
            ).fetchone()[0]
            == canonical
        )
        dump = tmp_path / "upgrade.dump"
        subprocess.run(
            [
                "pg_dump",
                "--format=custom",
                "--file",
                str(dump),
                "--no-password",
                name,
            ],
            env=pg_env,
            check=True,
        )
    subprocess.run(
        [
            "pg_restore",
            "--exit-on-error",
            "--no-password",
            "--dbname",
            restored,
            str(dump),
        ],
        env=pg_env,
        check=True,
    )
    with psycopg.connect(base + "/" + restored) as db:
        assert db.execute(
            "select entity_id,asset_id from assets.mentions"
        ).fetchone() == (entity, canonical)
        assert db.execute(
            "select id,active_generation,sha256 from knowledge.versions"
        ).fetchone() == (version, active, "a" * 64)
        assert set(db.execute("select id from knowledge.chunks").fetchall()) == {
            (c,) for c in chunks
        }
        assert db.execute(
            "select principal_id from identity.external_identities where subject='historical'"
        ).fetchone() == (who,)
        assert db.execute(
            "select user_id from public.organizational_users"
        ).fetchone() == ("old-id",)
