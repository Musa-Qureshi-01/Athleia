BEGIN;
ALTER TABLE knowledge.versions ADD COLUMN active_generation uuid NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000';
-- Keep the active search pointer on the document. Its foreign key follows generation
-- activation in the same transaction and lets the existing scoped search index serve queries.
ALTER TABLE knowledge.versions ADD UNIQUE(id,active_generation);
ALTER TABLE knowledge.documents ADD COLUMN active_generation uuid NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000',
 ADD FOREIGN KEY(active_version,active_generation) REFERENCES knowledge.versions(id,active_generation) ON UPDATE CASCADE;
CREATE FUNCTION knowledge.document_generation() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 SELECT coalesce((SELECT active_generation FROM knowledge.versions WHERE id=NEW.active_version),
 '00000000-0000-0000-0000-000000000000'::uuid) INTO NEW.active_generation;
 RETURN NEW;
END $$;
CREATE TRIGGER document_generation BEFORE UPDATE OF active_version ON knowledge.documents
 FOR EACH ROW WHEN (OLD.active_version IS DISTINCT FROM NEW.active_version) EXECUTE FUNCTION knowledge.document_generation();
REVOKE ALL ON FUNCTION knowledge.document_generation() FROM PUBLIC;
ALTER TABLE knowledge.jobs ADD COLUMN stage text NOT NULL DEFAULT 'queued';
ALTER TABLE knowledge.chunks DROP CONSTRAINT chunks_version_id_ordinal_key,
 ADD COLUMN generation uuid NOT NULL DEFAULT coalesce(nullif(current_setting('axios.index_generation',true),'')::uuid,'00000000-0000-0000-0000-000000000000'),
 ADD COLUMN source_ref integer, ADD COLUMN parent_chunk_id uuid,
 ADD CONSTRAINT chunk_generation_ordinal UNIQUE(version_id,generation,ordinal),
 ADD CONSTRAINT chunk_generation_identity UNIQUE(version_id,generation,id),
 ADD FOREIGN KEY(version_id,generation,parent_chunk_id) REFERENCES knowledge.chunks(version_id,generation,id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE knowledge.artifacts ADD COLUMN structure jsonb, ADD COLUMN generation uuid;
UPDATE knowledge.jobs SET stage=CASE state WHEN 'succeeded' THEN 'activated' WHEN 'running' THEN 'validation' ELSE state END
WHERE state<>'pending';
UPDATE knowledge.versions SET media_type='text/markdown' WHERE lower(filename) LIKE '%.md';
CREATE OR REPLACE VIEW knowledge.pages WITH(security_invoker=true) AS
 SELECT c.tenant_id,c.workspace_id,c.version_id,c.page,min(c.start_offset) AS start_offset,
 max(c.start_offset+length(c.content)) AS end_offset,count(*) AS chunk_count FROM knowledge.chunks c
 JOIN knowledge.versions v ON v.id=c.version_id AND v.active_generation=c.generation
 GROUP BY c.tenant_id,c.workspace_id,c.version_id,c.page;
CREATE INDEX extraction_reuse ON knowledge.versions(tenant_id,workspace_id,sha256);
CREATE INDEX chunk_reuse ON knowledge.chunks(tenant_id,workspace_id,model_id,content_sha256);

CREATE FUNCTION knowledge.version_format() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 NEW.media_type:=CASE lower(substring(NEW.filename from '[^.]+$'))
 WHEN 'pdf' THEN 'application/pdf' WHEN 'docx' THEN 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
 WHEN 'pptx' THEN 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
 WHEN 'xlsx' THEN 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
 WHEN 'html' THEN 'text/html' WHEN 'md' THEN 'text/markdown' WHEN 'csv' THEN 'text/csv'
 WHEN 'png' THEN 'image/png' WHEN 'jpg' THEN 'image/jpeg' WHEN 'jpeg' THEN 'image/jpeg' ELSE 'text/plain' END;
 RETURN NEW;
END $$;
CREATE TRIGGER version_format BEFORE INSERT ON knowledge.versions FOR EACH ROW EXECUTE FUNCTION knowledge.version_format();

CREATE FUNCTION knowledge.ingestion_admit() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF NEW.operation='index' AND NEW.state='pending' THEN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.tenant_id::text,54));
  IF (TG_OP='INSERT' OR OLD.state NOT IN ('pending','running')) AND (SELECT count(*) FROM knowledge.jobs WHERE tenant_id=NEW.tenant_id AND operation='index' AND state IN ('pending','running') AND id<>NEW.id)>=256
  THEN RAISE EXCEPTION 'Ingestion backlog full' USING ERRCODE='AX529'; END IF;
  NEW.stage:='queued';
 ELSIF NEW.state IN ('failed','cancelled') THEN
  NEW.stage:=NEW.state;
  IF NEW.state='cancelled' AND NEW.operation='index' THEN
   UPDATE knowledge.versions v SET state=CASE WHEN EXISTS(SELECT FROM knowledge.chunks c WHERE c.version_id=v.id AND c.generation=v.active_generation) THEN 'indexed' ELSE 'stored' END
   WHERE v.id=NEW.version_id AND v.state IN ('stored','processing','indexed');
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER ingestion_admit BEFORE INSERT OR UPDATE OF state ON knowledge.jobs FOR EACH ROW
 WHEN (NEW.state IN ('pending','failed','cancelled')) EXECUTE FUNCTION knowledge.ingestion_admit();

CREATE OR REPLACE FUNCTION knowledge.cancel_job(k uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE d uuid;
BEGIN
 PERFORM knowledge.require_writer();
 SELECT v.document_id INTO d FROM knowledge.jobs j JOIN knowledge.versions v ON v.id=j.version_id WHERE j.id=k;
 IF NOT knowledge.doc_access(d,true) THEN RAISE insufficient_privilege; END IF;
 PERFORM 1 FROM knowledge.documents WHERE id=d FOR UPDATE;
 UPDATE knowledge.jobs SET state='cancelled',lease=NULL,updated_at=now() WHERE id=k AND operation='index' AND state IN ('pending','running');
 IF NOT FOUND THEN RETURN false; END IF;
 RETURN true;
END $$;

CREATE FUNCTION knowledge.worker_stage(k uuid,f uuid,s text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE fn text; doc uuid; actor uuid; tenant uuid; space uuid;
BEGIN
 IF s NOT IN ('validation','parsing','extraction','normalization','chunking','embedding','indexing') THEN RAISE check_violation; END IF;
 SELECT v.filename,d.id,v.creator,v.tenant_id,v.workspace_id INTO fn,doc,actor,tenant,space FROM knowledge.jobs j JOIN knowledge.versions v ON v.id=j.version_id
 JOIN knowledge.documents d ON d.id=v.document_id JOIN identity.principals p ON p.id=v.creator
 JOIN tenancy.tenants t ON t.id=j.tenant_id LEFT JOIN consumer.accounts a ON a.id=t.account_id
 LEFT JOIN organizations.organizations o ON o.id=t.organization_id
 WHERE j.id=k AND j.operation='index' AND j.state='running' AND j.lease=f AND j.lease_until>clock_timestamp()
 AND d.lifecycle='active' AND p.active AND NOT EXISTS(SELECT FROM knowledge.collections c WHERE c.id=d.collection_id AND c.archived)
 AND ((a.principal_id=p.id AND a.status='active') OR (o.active AND EXISTS(SELECT FROM organizations.memberships m
 JOIN access.role_permissions r ON r.role=m.role WHERE m.organization_id=o.id AND m.principal_id=p.id AND m.active AND r.permission='documents.upload')));
 IF fn IS NOT NULL THEN
  PERFORM set_config('axios.principal',actor::text,true),set_config('axios.tenant',tenant::text,true),set_config('axios.workspace',space::text,true);
  IF NOT knowledge.doc_access(doc,true) OR NOT EXISTS(SELECT FROM access.application_entitlements e WHERE e.tenant_id=tenant AND e.application='documents') THEN fn:=NULL; END IF;
 END IF;
 IF fn IS NULL THEN
  UPDATE knowledge.jobs SET state='cancelled',lease=NULL,stage='cancelled' WHERE id=k AND lease=f AND state='running' AND lease_until>clock_timestamp();
  RETURN NULL;
 END IF;
 UPDATE knowledge.jobs SET stage=s,updated_at=now(),lease_until=clock_timestamp()+interval '3 minutes'
 WHERE id=k AND lease=f AND state='running' AND lease_until>clock_timestamp();
 IF NOT FOUND THEN RETURN NULL; END IF;
 RETURN fn;
END $$;
CREATE FUNCTION knowledge.reuse_structure(k uuid,f uuid,profile_name text) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT a.structure FROM knowledge.jobs j JOIN knowledge.versions v ON v.id=j.version_id
 JOIN knowledge.versions prior ON (prior.tenant_id,prior.workspace_id,prior.sha256,prior.media_type)=(v.tenant_id,v.workspace_id,v.sha256,v.media_type)
 JOIN knowledge.artifacts a ON a.version_id=prior.id AND a.profile=profile_name AND a.generation=prior.active_generation
 JOIN knowledge.documents d ON d.id=prior.document_id AND d.lifecycle='active'
 WHERE j.id=k AND j.state='running' AND j.lease=f AND j.lease_until>clock_timestamp() AND j.operation='index' LIMIT 1
$$;
CREATE FUNCTION knowledge.reuse_vectors(k uuid,f uuid,model text,hashes text[]) RETURNS TABLE(digest text,vector real[]) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT DISTINCT ON(c.content_sha256) c.content_sha256,c.embedding FROM knowledge.jobs j
 JOIN knowledge.chunks c ON (c.tenant_id,c.workspace_id)=(j.tenant_id,j.workspace_id)
 WHERE j.id=k AND j.state='running' AND j.lease=f AND j.lease_until>clock_timestamp() AND j.operation='index'
 AND c.model_id=model AND cardinality(hashes)<=128 AND c.content_sha256=ANY(hashes)
$$;
CREATE FUNCTION knowledge.publish(k uuid,f uuid,parts jsonb,structure jsonb,profile_name text,model text,provider_name text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE v knowledge.versions; first_id uuid; n integer; payload bytea;
BEGIN
 SELECT ver.* INTO v FROM knowledge.versions ver JOIN knowledge.jobs j ON j.version_id=ver.id WHERE j.id=k;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM 1 FROM knowledge.documents WHERE id=v.document_id FOR UPDATE;
 IF knowledge.worker_stage(k,f,'indexing') IS NULL THEN RETURN false; END IF;
 IF jsonb_typeof(structure->'blocks') IS DISTINCT FROM 'array' OR jsonb_array_length(structure->'blocks') NOT BETWEEN 1 AND 10000
 OR length(structure::text)>16777216 OR length(profile_name)>160 OR length(model)>180 OR provider_name NOT IN ('local','ollama') THEN RAISE check_violation; END IF;
 INSERT INTO knowledge.models(id,dimensions,metric,provider,preprocessing) VALUES(model,384,'cosine',provider_name,model) ON CONFLICT DO NOTHING;
 IF NOT EXISTS(SELECT FROM knowledge.models WHERE id=model AND provider=provider_name AND lifecycle='active') THEN RAISE check_violation; END IF;
 PERFORM set_config('axios.index_generation',f::text,true);
 IF NOT knowledge.finish(k,f,parts) THEN RETURN false; END IF;
 UPDATE knowledge.chunks c SET model_id=model,extraction_profile=profile_name,source_ref=(part->>'block')::integer
 FROM jsonb_array_elements(parts) part WHERE c.version_id=v.id AND c.generation=f AND c.ordinal=(part->>'ordinal')::integer;
 UPDATE knowledge.chunks child SET parent_chunk_id=parent.id
 FROM jsonb_array_elements(parts) part JOIN knowledge.chunks parent ON parent.version_id=v.id
 AND parent.generation=f AND parent.ordinal=(part->>'parent')::integer
 WHERE child.version_id=v.id AND child.generation=f AND child.ordinal=(part->>'ordinal')::integer
 AND parent.ordinal<child.ordinal;
 SELECT id INTO STRICT first_id FROM knowledge.chunks WHERE version_id=v.id AND generation=f AND ordinal=0;
 payload:=convert_to(structure::text,'UTF8');
 INSERT INTO knowledge.artifacts(tenant_id,workspace_id,version_id,kind,profile,chunk_id,media_type,bytes,sha256,structure,generation)
 VALUES(v.tenant_id,v.workspace_id,v.id,'source-structure',profile_name,first_id,'application/json',length(payload),encode(sha256(payload),'hex'),structure,f);
 UPDATE knowledge.versions SET active_generation=f WHERE id=v.id;
 UPDATE knowledge.jobs SET stage='activated' WHERE id=k;
 RETURN true;
END $$;
CREATE FUNCTION knowledge.ingestion_failure(k uuid,f uuid,reason text,terminal boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF reason NOT IN ('invalid_document','resource_limit','parser_timeout','parser_unavailable','storage_unavailable','embedding_unavailable','processing_error','empty_document') THEN RAISE check_violation; END IF;
 IF knowledge.finish(k,f,NULL,reason) THEN
 UPDATE knowledge.jobs SET error_code=reason,state=CASE WHEN terminal THEN 'failed' ELSE state END,stage=CASE WHEN terminal OR state='failed' THEN 'failed' ELSE 'queued' END WHERE id=k;
 UPDATE knowledge.versions SET state='failed' WHERE id=(SELECT version_id FROM knowledge.jobs WHERE id=k AND state='failed' AND operation='index');
 END IF;
END $$;
CREATE FUNCTION knowledge.reprocess(v uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE k uuid; d uuid;
BEGIN
 PERFORM knowledge.require_writer();
 SELECT document_id INTO d FROM knowledge.versions WHERE id=v;
 IF NOT knowledge.doc_access(d,true) THEN RAISE insufficient_privilege; END IF;
 PERFORM 1 FROM knowledge.documents WHERE id=d FOR UPDATE;
 UPDATE knowledge.jobs SET state='pending',lease=NULL,attempts=0,error_code=NULL,available_at=now(),updated_at=now()
 WHERE version_id=v AND operation='index' AND state IN ('succeeded','failed','cancelled') RETURNING id INTO k;
 IF k IS NULL THEN SELECT id INTO k FROM knowledge.jobs WHERE version_id=v AND operation='index' AND state IN ('pending','running'); END IF;
 IF k IS NULL THEN RAISE EXCEPTION 'Revision unavailable' USING ERRCODE='AX409'; END IF;
 RETURN k;
END $$;
CREATE OR REPLACE FUNCTION knowledge.live_chunk(c uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT FROM knowledge.chunks h JOIN knowledge.versions v ON v.id=h.version_id AND v.active_generation=h.generation
 JOIN knowledge.documents d ON d.active_version=v.id WHERE h.id=c AND knowledge.doc_access(d.id))
$$;
REVOKE ALL ON FUNCTION knowledge.worker_stage(uuid,uuid,text),knowledge.reuse_structure(uuid,uuid,text),knowledge.reuse_vectors(uuid,uuid,text,text[]),
 knowledge.publish(uuid,uuid,jsonb,jsonb,text,text,text),knowledge.ingestion_failure(uuid,uuid,text,boolean),knowledge.reprocess(uuid),
 knowledge.ingestion_admit(),knowledge.version_format() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION knowledge.worker_stage(uuid,uuid,text),knowledge.reuse_structure(uuid,uuid,text),knowledge.reuse_vectors(uuid,uuid,text,text[]),
 knowledge.publish(uuid,uuid,jsonb,jsonb,text,text,text),knowledge.ingestion_failure(uuid,uuid,text,boolean) TO axios_index_worker;
GRANT EXECUTE ON FUNCTION knowledge.reprocess(uuid) TO axios_runtime;
COMMIT;
