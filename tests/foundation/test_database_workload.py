"""Matched warm query plans on one disposable database before and after Task 06A."""

import json
import math
import os
from pathlib import Path
from statistics import median
from time import perf_counter_ns
from uuid import uuid4

import psycopg
from psycopg import sql
import pytest

from test_database_architecture import migrate


def measure(db, query, args):
    for _ in range(5):
        rows = db.execute(query, args).fetchall()
    elapsed = []
    for _ in range(41):
        start = perf_counter_ns()
        assert db.execute(query, args).fetchall() == rows
        elapsed.append((perf_counter_ns() - start) / 1e6)
    plan = db.execute(
        "explain (analyze,buffers,format json) " + query, args
    ).fetchone()[0][0]
    return {
        "rows": len(rows),
        "p50_ms": round(median(elapsed), 3),
        "p95_ms": round(sorted(elapsed)[math.ceil(0.95 * len(elapsed)) - 1], 3),
        "plan": plan,
    }


@pytest.mark.skipif(
    os.getenv("AXIOS_DB_BENCHMARK") != "1", reason="opt-in matched database workload"
)
def test_database_workload(knowledge_db):
    base = knowledge_db[0].rsplit("/", 1)[0]
    name = "workload_" + uuid4().hex
    with psycopg.connect(base + "/postgres", autocommit=True) as admin:
        admin.execute(
            sql.SQL("create database {} template existing").format(sql.Identifier(name))
        )
    with psycopg.connect(base + "/" + name, autocommit=True) as db:
        migrate(db, "rollback")
        db.execute("select set_config('axios.request',%s,false)", (str(uuid4()),))
        db.execute(
            """select identity.bind_session('evaluation','https://db.test',g::text,'db'||g||'@example.test',g::text,
                        now()+interval '1 day') from generate_series(1,8) g"""
        )
        db.execute(
            """insert into knowledge.documents(tenant_id,workspace_id,creator,title)
                      select t.id,w.id,a.principal_id,'Bench' from tenancy.tenants t join tenancy.workspaces w on w.tenant_id=t.id
                      join consumer.accounts a on a.id=t.account_id"""
        )
        db.execute(
            """insert into knowledge.versions(tenant_id,workspace_id,document_id,creator,ordinal,filename,media_type,bytes,sha256,backend,bucket,request_key,state)
                     select tenant_id,workspace_id,id,creator,g,'spec.txt','text/plain',200,repeat('c',64),'local','bench',gen_random_uuid(),'indexed'
                     from knowledge.documents cross join generate_series(1,1000) g"""
        )
        db.execute(
            """insert into knowledge.chunks(tenant_id,workspace_id,version_id,ordinal,page,start_offset,content,section,identifiers,model_id,embedding)
                     select tenant_id,workspace_id,id,0,1,0,'Reviewed specifications','Operation','{}','axios-hash-v1', array_fill(0::real,array[384])
                     from knowledge.versions"""
        )
        db.execute(
            """insert into knowledge.artifacts(tenant_id,workspace_id,version_id,chunk_id,generation,kind,profile,structure,media_type,bytes,sha256)
                     select tenant_id,workspace_id,version_id,id,generation,'source-structure','fixture','{"blocks":[{"text":"test"}]}','application/json',28,repeat('c',64)
                     from knowledge.chunks"""
        )
        db.execute(
            """insert into knowledge.jobs(tenant_id,workspace_id,version_id,operation,state)
                     select tenant_id,workspace_id,id,'index',case when ordinal<=32 then 'pending' else 'succeeded' end from knowledge.versions"""
        )
        db.execute(
            "update knowledge.documents d set active_version=v.id from knowledge.versions v where v.document_id=d.id and v.ordinal=1000"
        )
        db.execute(
            """insert into knowledge.conversations(tenant_id,workspace_id,owner_id,title,updated_at,archived)
                     select tenant_id,workspace_id,creator,'Shift '||g,now()-g*interval '1 minute',g%10=0
                     from knowledge.documents cross join generate_series(1,1000) g"""
        )
        for table in (
            "jobs",
            "artifacts",
            "versions",
            "documents",
            "chunks",
            "conversations",
        ):
            db.execute(sql.SQL("analyze knowledge.{}").format(sql.Identifier(table)))
        tenant, space, actor, version, gen = db.execute(
            "select tenant_id,workspace_id,creator,active_version,active_generation from knowledge.documents order by id limit 1"
        ).fetchone()
        db.execute(
            "select set_config('axios.principal',%s,false),set_config('axios.tenant',%s,false),set_config('axios.workspace',%s,false)",
            tuple(map(str, (actor, tenant, space))),
        )
        report = {
            "postgres": db.info.server_version,
            "tenants": 8,
            "versions": 8000,
            "chunks": 8000,
            "artifacts": 8000,
            "jobs": 8000,
            "conversations": 8000,
            "pending_jobs": 256,
            "warmup": 5,
            "samples": 41,
        }
        for phase in ("before", "after"):
            if phase == "after":
                migrate(db, "migrations")
            data = report[phase] = {}
            data["admission_count"] = measure(
                db,
                "select count(*) from knowledge.jobs where tenant_id=%s and operation='index' and state in ('pending','running')",
                (tenant,),
            )
            db.execute("set role axios_runtime")
            listing = "select id,title,updated_at from knowledge.conversations "
            if phase == "after":
                listing += "where tenant_id=%s and workspace_id=%s and owner_id=%s and not archived "
            data["recent_chats"] = measure(
                db,
                listing + "order by updated_at desc,id limit 100",
                (tenant, space, actor) if phase == "after" else (),
            )
            assert data["recent_chats"]["rows"] == 100
            data["preview"] = measure(
                db,
                "select b.item from knowledge.artifacts a,lateral jsonb_array_elements(a.structure->'blocks') b(item) where version_id=%s and generation=%s",
                (version, gen),
            )
            query = (
                "select c.id from knowledge.chunks c join knowledge.documents d on "
                "(c.tenant_id,c.workspace_id,c.version_id,c.generation)=(d.tenant_id,d.workspace_id,d.active_version,d.active_generation) "
                "where d.lifecycle='active' and d.tenant_id=tenancy.selected() and d.workspace_id=knowledge.space()"
                if phase == "before"
                else "select id from knowledge.live_passages"
            )
            data["live_evidence"] = measure(db, query, ())
            assert data["preview"]["rows"] == data["live_evidence"]["rows"] == 1
            db.execute("reset role")
        if dest := os.getenv("AXIOS_DB_BENCHMARK_REPORT"):
            Path(dest).write_text(json.dumps(report, indent=2), encoding="utf8")
