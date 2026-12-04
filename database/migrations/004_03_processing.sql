BEGIN;
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='axios_index_worker') THEN CREATE ROLE axios_index_worker NOLOGIN NOBYPASSRLS; END IF;
 IF EXISTS(SELECT FROM pg_roles WHERE rolname='axios_index_worker' AND (rolcanlogin OR rolbypassrls OR rolsuper OR rolcreaterole)) THEN RAISE EXCEPTION 'Unsafe worker group'; END IF;
END $$;
CREATE FUNCTION knowledge.claim() RETURNS TABLE(job_id uuid, token uuid, operation text, id uuid, tenant_id uuid,workspace_id uuid,document_id uuid,
 backend text,bucket text,bytes integer,sha256 text) LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE j knowledge.jobs; stale uuid;
BEGIN
 -- Expired registrations also cover a published object whose completion transaction failed.
 SELECT v.id INTO stale FROM knowledge.versions v WHERE v.state='uploading' AND v.expires_at<now()
 AND NOT EXISTS(SELECT FROM knowledge.jobs q WHERE q.version_id=v.id AND q.operation='purge')
 ORDER BY v.expires_at LIMIT 1 FOR UPDATE SKIP LOCKED;
 IF FOUND THEN
 INSERT INTO knowledge.jobs(tenant_id,workspace_id,version_id,operation)
 SELECT v.tenant_id,v.workspace_id,v.id,'purge' FROM knowledge.versions v WHERE v.id=stale ON CONFLICT DO NOTHING;
 END IF;
 SELECT q.* INTO j FROM knowledge.jobs q JOIN knowledge.versions v ON v.id=q.version_id
 JOIN knowledge.documents d ON d.id=v.document_id JOIN tenancy.tenants t ON t.id=q.tenant_id
 LEFT JOIN organizations.organizations o ON o.id=t.organization_id LEFT JOIN consumer.accounts a ON a.id=t.account_id
 WHERE (q.state='pending' AND q.available_at<=now() OR q.state='running' AND q.lease_until<now())
 AND (q.operation='purge' OR (d.lifecycle='active' AND (o.active OR a.status='active')))
 ORDER BY q.available_at,q.created_at LIMIT 1 FOR UPDATE OF q SKIP LOCKED;
 IF NOT FOUND THEN RETURN; END IF;
 IF j.attempts>=5 THEN
 UPDATE knowledge.jobs SET state='failed',lease=NULL,error_code='retry_limit',updated_at=now() WHERE knowledge.jobs.id=j.id;
 UPDATE knowledge.versions SET state='failed' WHERE knowledge.versions.id=j.version_id AND j.operation='index';
 RETURN; END IF;
 UPDATE knowledge.jobs SET state='running',attempts=attempts+1,lease=gen_random_uuid(),lease_until=now()+interval '3 minutes',updated_at=now()
 WHERE knowledge.jobs.id=j.id RETURNING * INTO j;
 IF j.operation='index' THEN UPDATE knowledge.versions SET state='processing' WHERE knowledge.versions.id=j.version_id; END IF;
 RETURN QUERY SELECT j.id,j.lease,j.operation,v.id,v.tenant_id,v.workspace_id,v.document_id,v.backend,v.bucket,v.bytes,v.sha256
 FROM knowledge.versions v WHERE v.id=j.version_id;
END $$;
CREATE FUNCTION knowledge.finish(k uuid,fence uuid,parts jsonb,failure text DEFAULT NULL) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE j knowledge.jobs; v knowledge.versions; d knowledge.documents; part jsonb; cid uuid; tag text; prev uuid; ent uuid;
BEGIN
 SELECT * INTO j FROM knowledge.jobs WHERE id=k;
 IF NOT FOUND THEN RETURN false; END IF;
 SELECT * INTO v FROM knowledge.versions WHERE id=j.version_id;
 SELECT * INTO d FROM knowledge.documents WHERE id=v.document_id FOR UPDATE;
 SELECT * INTO j FROM knowledge.jobs WHERE id=k FOR UPDATE;
 IF j.state!='running' OR j.lease IS DISTINCT FROM fence OR j.lease_until<=clock_timestamp() THEN RETURN false; END IF;
 IF failure IS NOT NULL THEN
 UPDATE knowledge.jobs SET state=CASE WHEN attempts>=5 THEN 'failed' ELSE 'pending' END,lease=NULL,
 available_at=now()+make_interval(secs=>attempts*5),error_code='processing_error',updated_at=now() WHERE id=k;
 UPDATE knowledge.versions SET state='failed' WHERE id=v.id AND j.operation='index' AND j.attempts>=5;
 RETURN true; END IF;
 IF j.operation='purge' THEN
  UPDATE knowledge.messages SET content='[Source removed]',state='complete' WHERE id IN
   (SELECT c.message_id FROM knowledge.citations c JOIN knowledge.chunks h ON h.id=c.chunk_id WHERE h.version_id=v.id);
  DELETE FROM knowledge.citations c USING knowledge.chunks h WHERE c.chunk_id=h.id AND h.version_id=v.id;
  DELETE FROM knowledge.edges e WHERE EXISTS(SELECT FROM knowledge.chunks h WHERE h.version_id=v.id AND (h.id=e.evidence OR EXISTS(
   SELECT FROM knowledge.entities n WHERE n.evidence=h.id AND n.id IN (e.source_id,e.target_id))));
  DELETE FROM knowledge.entities n USING knowledge.chunks h WHERE n.evidence=h.id AND h.version_id=v.id;
  DELETE FROM knowledge.chunks WHERE version_id=v.id;
  UPDATE knowledge.versions SET state='purged' WHERE id=v.id;
 ELSE
  IF d.lifecycle!='active' OR NOT EXISTS(SELECT FROM identity.principals p WHERE p.id=v.creator AND p.active) OR NOT EXISTS(SELECT FROM tenancy.tenants t LEFT JOIN consumer.accounts a ON a.id=t.account_id
    LEFT JOIN organizations.organizations o ON o.id=t.organization_id WHERE t.id=v.tenant_id AND ((a.status='active' AND a.principal_id=v.creator) OR (o.active AND EXISTS(SELECT FROM organizations.memberships m JOIN access.role_permissions rp ON rp.role=m.role WHERE m.organization_id=o.id AND m.principal_id=v.creator AND m.active AND rp.permission='documents.upload')))) THEN
   UPDATE knowledge.jobs SET state='cancelled',lease=NULL,updated_at=now() WHERE id=k; RETURN false;
  END IF;
  IF jsonb_typeof(parts) IS DISTINCT FROM 'array' OR jsonb_array_length(parts) NOT BETWEEN 1 AND 8192 THEN RAISE check_violation; END IF;
  FOR part IN SELECT value FROM jsonb_array_elements(parts) LOOP
   INSERT INTO knowledge.chunks(tenant_id,workspace_id,version_id,ordinal,page,start_offset,content,section,identifiers,model_id,embedding)
   VALUES(v.tenant_id,v.workspace_id,v.id,(part->>'ordinal')::integer,(part->>'page')::integer,(part->>'offset')::integer,part->>'text',part->>'section',
    ARRAY(SELECT jsonb_array_elements_text(part->'tags')),'axios-hash-v1',ARRAY(SELECT jsonb_array_elements_text(part->'vector')::real)) RETURNING id INTO cid;
   prev:=NULL;
   FOR tag IN SELECT jsonb_array_elements_text(part->'tags') LIMIT 16 LOOP
    INSERT INTO knowledge.entities(tenant_id,workspace_id,evidence,kind,name) VALUES(v.tenant_id,v.workspace_id,cid,'identifier',tag) RETURNING id INTO ent;
    IF prev IS NOT NULL THEN INSERT INTO knowledge.edges(tenant_id,workspace_id,evidence,source_id,target_id,kind)
     VALUES(v.tenant_id,v.workspace_id,cid,prev,ent,'co_mentioned'); END IF;
    prev:=ent;
   END LOOP;
  END LOOP;
  UPDATE knowledge.versions SET state='indexed' WHERE id=v.id;
  UPDATE knowledge.documents SET active_version=v.id,updated_at=now() WHERE id=d.id AND
   (active_version IS NULL OR v.ordinal>(SELECT ordinal FROM knowledge.versions WHERE id=d.active_version));
 END IF;
 UPDATE knowledge.jobs SET state='succeeded',lease=NULL,error_code=NULL,updated_at=now() WHERE id=k;
 RETURN true;
END $$;
CREATE FUNCTION knowledge.retry_job(k uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE d uuid;
BEGIN
 PERFORM knowledge.require_writer();
 SELECT v.document_id INTO d FROM knowledge.jobs j JOIN knowledge.versions v ON v.id=j.version_id WHERE j.id=k;
 IF NOT knowledge.doc_access(d,true) THEN RAISE insufficient_privilege; END IF;
 UPDATE knowledge.jobs SET state='pending',attempts=0,lease=NULL,error_code=NULL,available_at=now(),updated_at=now()
 WHERE id=k AND operation='index' AND state IN ('failed','cancelled'); RETURN FOUND;
END $$;
CREATE FUNCTION knowledge.live_chunk(c uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT FROM knowledge.chunks h JOIN knowledge.documents d ON d.active_version=h.version_id WHERE h.id=c AND knowledge.doc_access(d.id))
$$;
ALTER POLICY entity_read ON knowledge.entities USING(knowledge.live_chunk(evidence));
ALTER POLICY edge_read ON knowledge.edges USING(knowledge.live_chunk(evidence) AND EXISTS(SELECT FROM knowledge.entities WHERE id=source_id)
 AND EXISTS(SELECT FROM knowledge.entities WHERE id=target_id));
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA knowledge FROM PUBLIC;
GRANT USAGE ON SCHEMA knowledge TO axios_index_worker;
GRANT EXECUTE ON FUNCTION knowledge.claim(),knowledge.finish(uuid,uuid,jsonb,text) TO axios_index_worker;
GRANT EXECUTE ON FUNCTION knowledge.retry_job(uuid),knowledge.live_chunk(uuid) TO axios_runtime;
COMMIT;
