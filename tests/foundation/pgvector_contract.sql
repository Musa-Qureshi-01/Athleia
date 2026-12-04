-- Run only on a disposable migrated database with the vector extension already installed.
BEGIN;
SET LOCAL ROLE axios_runtime;
SELECT set_config('axios.request',gen_random_uuid()::text,true);
SELECT identity.bind_session('evaluation','https://vector.fixture','first','first@fixture.test','vector-1',now()+interval '1 hour');
SELECT set_config('axios.tenant',(SELECT tenant_id::text FROM tenancy.available() LIMIT 1),true);
SELECT set_config('axios.workspace',(SELECT id::text FROM tenancy.workspaces LIMIT 1),true);
SELECT set_config('fixture.version',knowledge.begin_upload(gen_random_uuid(),NULL,NULL,'Unit','private','unit.txt',3,repeat('a',64),'local','fixture')::text,true);
SELECT knowledge.complete_upload(current_setting('fixture.version')::uuid);
SET LOCAL ROLE axios_index_worker;
DO $$ DECLARE job record; BEGIN
 SELECT * INTO STRICT job FROM knowledge.claim();
 IF NOT knowledge.finish(job.job_id,job.token,jsonb_build_array(jsonb_build_object('ordinal',0,'page',1,'offset',0,'text','P-1','section','Page 1',
 'tags',jsonb_build_array('P-1'),'vector',to_jsonb(array_prepend(1::real,array_fill(0::real,array[383])))))) THEN RAISE EXCEPTION 'activation failed'; END IF;
END $$;
SET LOCAL ROLE axios_runtime;
DO $$ DECLARE score float8; BEGIN
 SELECT knowledge.cosine(h.embedding,array_prepend(1::real,array_fill(0::real,array[383]))) INTO STRICT score
 FROM knowledge.chunks h JOIN knowledge.documents d ON (d.tenant_id,d.workspace_id,d.active_version)=(h.tenant_id,h.workspace_id,h.version_id)
 WHERE d.tenant_id=tenancy.selected() AND d.workspace_id=knowledge.space();
 IF score IS DISTINCT FROM 1 OR knowledge.cosine(array[0,0]::real[],array[1,0]::real[]) IS DISTINCT FROM 0::float8 THEN RAISE EXCEPTION 'incorrect vector scores'; END IF;
END $$;
SELECT identity.bind_session('evaluation','https://vector.fixture','second','second@fixture.test','vector-2',now()+interval '1 hour');
SELECT set_config('axios.tenant',(SELECT tenant_id::text FROM tenancy.available() LIMIT 1),true);
SELECT set_config('axios.workspace',(SELECT id::text FROM tenancy.workspaces LIMIT 1),true);
DO $$ BEGIN
 IF EXISTS(SELECT FROM knowledge.chunks) THEN RAISE EXCEPTION 'foreign candidate visible'; END IF;
END $$;
ROLLBACK;
