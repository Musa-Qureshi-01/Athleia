BEGIN;
SET LOCAL lock_timeout='5s';
-- Freeze activation while checking the backfill watermark. Readers continue under MVCC.
LOCK TABLE knowledge.documents IN SHARE MODE;
DO $$ BEGIN
 IF EXISTS(SELECT FROM knowledge.documents d LEFT JOIN graph.sync s ON s.document_id=d.id
   WHERE d.active_version IS NOT NULL AND (s.applied IS NULL OR s.applied<>s.revision)) THEN
   RAISE EXCEPTION 'Finish the Graphify projection backfill before graph cutover' USING ERRCODE='55000';
 END IF;
END $$;
-- Preserve occurrence IDs for evidence and asset review. Graphify owns relationship construction.
CREATE OR REPLACE FUNCTION knowledge.finish(k uuid,fence uuid,parts jsonb,failure text DEFAULT NULL) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE j knowledge.jobs; v knowledge.versions; d knowledge.documents; part jsonb; cid uuid; tag text;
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
   FOR tag IN SELECT jsonb_array_elements_text(part->'tags') LIMIT 16 LOOP
    INSERT INTO knowledge.entities(tenant_id,workspace_id,evidence,kind,name) VALUES(v.tenant_id,v.workspace_id,cid,'identifier',tag);
   END LOOP;
  END LOOP;
  UPDATE knowledge.versions SET state='indexed' WHERE id=v.id;
  UPDATE knowledge.documents SET active_version=v.id,updated_at=now() WHERE id=d.id AND
   (active_version IS NULL OR v.ordinal>(SELECT ordinal FROM knowledge.versions WHERE id=d.active_version));
 END IF;
 UPDATE knowledge.jobs SET state='succeeded',lease=NULL,error_code=NULL,updated_at=now() WHERE id=k;
 RETURN true;
END $$;
COMMIT;
