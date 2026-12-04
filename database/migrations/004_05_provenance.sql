BEGIN;
CREATE FUNCTION knowledge.utf8_sha(body text) RETURNS text LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE SET search_path=pg_catalog AS $$
 SELECT encode(sha256(convert_to(body,'UTF8')),'hex')
$$;
REVOKE ALL ON FUNCTION knowledge.utf8_sha(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION knowledge.utf8_sha(text) TO axios_runtime;
ALTER TABLE knowledge.chunks ADD UNIQUE(version_id,id);
ALTER TABLE knowledge.models ADD COLUMN lifecycle text NOT NULL DEFAULT 'active' CHECK(lifecycle IN ('active','retired'));
ALTER TABLE knowledge.chunks ADD COLUMN created_at timestamptz NOT NULL DEFAULT now(),
 ADD COLUMN extraction_profile text NOT NULL DEFAULT 'utf8-formfeed-1600-v1',
 ADD COLUMN content_sha256 text GENERATED ALWAYS AS(knowledge.utf8_sha(content)) STORED;
CREATE VIEW knowledge.pages WITH(security_invoker=true) AS
 SELECT tenant_id,workspace_id,version_id,page,min(start_offset) AS start_offset,
 max(start_offset+length(content)) AS end_offset,count(*) AS chunk_count
 FROM knowledge.chunks GROUP BY tenant_id,workspace_id,version_id,page;
GRANT SELECT ON knowledge.pages TO axios_runtime;
CREATE TABLE knowledge.artifacts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL,workspace_id uuid NOT NULL,version_id uuid NOT NULL,
 kind text NOT NULL,profile text NOT NULL,chunk_id uuid,media_type text NOT NULL,bytes bigint NOT NULL CHECK(bytes>=0),
 sha256 text NOT NULL CHECK(sha256 ~ '^[0-9a-f]{64}$'),created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(tenant_id,workspace_id,version_id) REFERENCES knowledge.versions(tenant_id,workspace_id,id),
 FOREIGN KEY(version_id,chunk_id) REFERENCES knowledge.chunks(version_id,id) ON DELETE CASCADE);
ALTER TABLE knowledge.artifacts ENABLE ROW LEVEL SECURITY;
CREATE POLICY artifact_read ON knowledge.artifacts FOR SELECT TO axios_runtime USING(knowledge.visible_version(version_id));
GRANT SELECT ON knowledge.artifacts TO axios_runtime;
CREATE FUNCTION knowledge.queue_health() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('pending',count(*) FILTER(WHERE state='pending'),'running',count(*) FILTER(WHERE state='running'),
 'failed',count(*) FILTER(WHERE state='failed'),'oldest_pending_seconds',coalesce(extract(epoch from now()-min(created_at) FILTER(WHERE state='pending')),0),
 'retries',coalesce(sum(greatest(attempts-1,0)),0),'purge_backlog',count(*) FILTER(WHERE operation='purge' AND state IN ('pending','running','failed')),
 'expired_leases',count(*) FILTER(WHERE state='running' AND lease_until<now())) FROM knowledge.jobs
$$;
REVOKE ALL ON FUNCTION knowledge.queue_health() FROM PUBLIC;
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='axios_knowledge_monitor') THEN CREATE ROLE axios_knowledge_monitor NOLOGIN NOBYPASSRLS; END IF;
END $$;
GRANT USAGE ON SCHEMA knowledge TO axios_knowledge_monitor;
GRANT EXECUTE ON FUNCTION knowledge.queue_health() TO axios_knowledge_monitor;
-- Compute the set of readable parent IDs once per statement. All subqueries retain runtime RLS.
ALTER POLICY version_read ON knowledge.versions USING(
 state!='purged' AND tenant_id=(SELECT tenancy.selected()) AND workspace_id=(SELECT knowledge.space())
 AND document_id IN (SELECT d.id FROM knowledge.documents d
 WHERE d.tenant_id=(SELECT tenancy.selected()) AND d.workspace_id=(SELECT knowledge.space())));
ALTER POLICY chunk_read ON knowledge.chunks USING(
 tenant_id=(SELECT tenancy.selected()) AND workspace_id=(SELECT knowledge.space())
 AND version_id IN (SELECT v.id FROM knowledge.versions v
 WHERE v.tenant_id=(SELECT tenancy.selected()) AND v.workspace_id=(SELECT knowledge.space())));
COMMIT;
