"""Opt-in reproducible local workload. Uses the same disposable database as isolation tests."""

from concurrent.futures import ThreadPoolExecutor
from statistics import median
from time import perf_counter
from uuid import uuid4
import os
import psycopg
import pytest

from shared.auth.foundation.store import transaction, pool
from shared.knowledge.repository import list_docs, search
from test_knowledge import scope

pytestmark = pytest.mark.skipif(
    os.getenv("AXIOS_KNOWLEDGE_BENCHMARK") != "1", reason="opt-in workload"
)


def test_workload(knowledge_db, accounts):
    with transaction() as db:
        actor = scope(db, accounts, "owner")
    with psycopg.connect(knowledge_db[0]) as db:
        db.execute("select set_config('axios.request',%s,true)", (str(uuid4()),))
        for i in range(106):
            realm = "organizational" if i < 8 else "evaluation"
            db.execute(
                "select identity.bind_session(%s,'https://load.invalid',%s,%s,%s,now()+interval '1 hour')",
                (realm, str(i), str(i) + "@load.test", "load" + str(i)),
            )
            if i < 8:
                db.execute(
                    "select organizations.provision(%s,%s)",
                    ("Synthetic " + str(i), uuid4()),
                )
        db.execute("""create temporary table workload as
        with owners as (select t.id as t,w.id as w,coalesce(o.created_by,a.principal_id) as p,
          row_number() over(order by t.id) as n, count(*) over() as total from tenancy.tenants t
          join tenancy.workspaces w on w.tenant_id=t.id left join organizations.organizations o on o.id=t.organization_id
          left join consumer.accounts a on a.id=t.account_id)
        select g, t,w,p,gen_random_uuid() d,gen_random_uuid() v, gen_random_uuid() old from generate_series(1,1000) g
        join owners on n=1+((g-1)%total)""")
        db.execute(
            """insert into knowledge.documents(id,tenant_id,workspace_id,creator,title)
         select d,t,w,p,'Pump inspection '||g from workload"""
        )
        db.execute(
            """insert into knowledge.versions(id,tenant_id,workspace_id,document_id,ordinal,creator,filename,media_type,bytes,sha256,backend,bucket,request_key,state)
          select case when ord=1 then old else v end,t,w,d,ord,p,'pump.txt','text/plain',32,repeat('a',64),'local','fixture',gen_random_uuid(),'indexed'
          from workload cross join generate_series(1,2) ord"""
        )
        db.execute(
            "update knowledge.documents x set active_version=v from workload where x.id=d"
        )
        db.execute(
            """insert into knowledge.chunks(tenant_id,workspace_id,version_id,ordinal,page,start_offset,content,section,identifiers,model_id,embedding)
          select t,w,case when ord<9 then v else old end,ord,1,ord*32,'P-101 inspection '||g||' '||ord,'Test',array['P-101'],'axios-hash-v1',
          array_prepend(1::real,array_fill(0::real,array[383])) from workload cross join generate_series(0,9) ord"""
        )
        db.execute(
            """insert into knowledge.grants(tenant_id,workspace_id,document_id,org_role) select t,w,d,'member' from workload
          join tenancy.tenants tt on tt.id=t where tt.organization_id is not null"""
        )
        did = db.execute(
            "select d from workload where t=%s and w=%s limit 1",
            (actor["tenant_id"], actor["workspace_id"]),
        ).fetchone()[0]
        for table in ("documents", "versions", "chunks", "grants"):
            db.execute("analyze knowledge." + table)

    def measure(name, fn, n=9):
        times = []
        for i in range(n):
            start = perf_counter()
            fn()
            times.append((perf_counter() - start) * 1000)
        print(f"{name} n={n} median={median(times):.2f}ms max={max(times):.2f}ms")

    with transaction() as db:
        scope(db, accounts, "owner")
        measure("list", lambda: list_docs(db))
        for mode in ("SPARSE", "DENSE", "HYBRID"):
            measure(mode, lambda: search(db, "P-101", mode, 5))
        measure(
            "permission",
            lambda: db.execute("select knowledge.doc_access(%s)", (did,)).fetchone(),
        )
        print(
            "PLAN",
            *tuple(
                r["QUERY PLAN"]
                for r in db.execute(
                    "explain (analyze,buffers) select id from knowledge.documents where tenant_id=tenancy.selected() and workspace_id=knowledge.space() and id=%s",
                    (did,),
                )
            ),
            sep="\n",
        )

    def schedule():
        with transaction() as db:
            scope(db, accounts, "owner")
            v = db.execute(
                "select knowledge.begin_upload(%s,%s,null,'Load','private','load.txt',4,%s,'local','fixture') as id",
                (uuid4(), did, "a" * 64),
            ).fetchone()["id"]
            db.execute("select knowledge.complete_upload(%s)", (v,))

    measure("admit-and-enqueue", schedule)
    start = perf_counter()
    with ThreadPoolExecutor(8) as executor:
        list(executor.map(lambda _: schedule(), range(32)))
    print(
        f"32 concurrent same-document revisions, 8 clients: {(perf_counter()-start)*1000:.2f}ms"
    )
    print("pool", pool().get_stats())
