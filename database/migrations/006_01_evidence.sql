BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '2min';

ALTER TABLE knowledge.artifacts
 ADD CONSTRAINT artifact_generation_anchor FOREIGN KEY (version_id,generation,chunk_id)
 REFERENCES knowledge.chunks(version_id,generation,id) ON DELETE CASCADE NOT VALID,
 ADD CONSTRAINT artifact_structure_anchor CHECK (structure IS NULL OR
     (generation IS NOT NULL AND chunk_id IS NOT NULL)) NOT VALID;
ALTER TABLE knowledge.artifacts VALIDATE CONSTRAINT artifact_generation_anchor;
ALTER TABLE knowledge.artifacts VALIDATE CONSTRAINT artifact_structure_anchor;

ALTER TABLE knowledge.jobs ADD CONSTRAINT job_fence_state CHECK (
 attempts >= 0 AND ((state='running' AND lease IS NOT NULL AND lease_until IS NOT NULL)
 OR (state<>'running' AND lease IS NULL))) NOT VALID;
ALTER TABLE knowledge.jobs VALIDATE CONSTRAINT job_fence_state;

-- Publication can change status and generation, never the registered original.
CREATE FUNCTION knowledge.protect_original() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 RAISE EXCEPTION 'Registered source identity is immutable' USING ERRCODE='23514';
END $$;
CREATE TRIGGER protect_original BEFORE UPDATE ON knowledge.versions FOR EACH ROW
 WHEN ((OLD.id,OLD.tenant_id,OLD.workspace_id,OLD.document_id,OLD.ordinal,OLD.creator,OLD.filename,
        OLD.media_type,OLD.bytes,OLD.sha256,OLD.backend,OLD.bucket,OLD.request_key,OLD.created_at,OLD.registration)
 IS DISTINCT FROM
       (NEW.id,NEW.tenant_id,NEW.workspace_id,NEW.document_id,NEW.ordinal,NEW.creator,NEW.filename,
        NEW.media_type,NEW.bytes,NEW.sha256,NEW.backend,NEW.bucket,NEW.request_key,NEW.created_at,NEW.registration))
 EXECUTE FUNCTION knowledge.protect_original();
REVOKE ALL ON FUNCTION knowledge.protect_original() FROM PUBLIC;

CREATE INDEX artifact_version_generation ON knowledge.artifacts(version_id,generation);
CREATE INDEX jobs_tenant_backlog ON knowledge.jobs(tenant_id)
 WHERE operation='index' AND state IN ('pending','running');

-- Scope can be authorized once per statement; compare each candidate with that selected scope.
ALTER POLICY chat_read ON knowledge.conversations USING (
 owner_id=(SELECT identity.actor()) AND NOT archived
 AND tenant_id=(SELECT tenancy.selected()) AND workspace_id=(SELECT knowledge.space())
 AND (SELECT knowledge.in_scope(tenancy.selected(),knowledge.space())));

-- The private history endpoint uses last activity with a UUID tie-break.
CREATE INDEX conversation_recent ON knowledge.conversations
 (tenant_id,workspace_id,owner_id,updated_at DESC,id) WHERE NOT archived;
DROP INDEX knowledge.conversation_owner;

CREATE VIEW knowledge.live_passages WITH (security_invoker=true) AS
 SELECT c.id,c.tenant_id,c.workspace_id,c.version_id,c.generation,c.ordinal,c.page,c.section,c.start_offset,
        c.content,c.identifiers,c.model_id,c.embedding,c.search_vector,c.parent_chunk_id,c.source_ref,
        d.id AS document_id,d.title AS document_name,d.collection_id
 FROM knowledge.documents d JOIN knowledge.chunks c
 ON (c.tenant_id,c.workspace_id,c.version_id,c.generation)=(d.tenant_id,d.workspace_id,d.active_version,d.active_generation)
 WHERE d.lifecycle='active' AND d.tenant_id=(SELECT tenancy.selected()) AND d.workspace_id=(SELECT knowledge.space());
GRANT SELECT ON knowledge.live_passages TO axios_runtime;
COMMIT;
