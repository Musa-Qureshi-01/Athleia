BEGIN;
SET LOCAL lock_timeout='3s';
DROP VIEW knowledge.live_passages;
CREATE INDEX conversation_owner ON knowledge.conversations(tenant_id,workspace_id,owner_id,created_at DESC);
DROP INDEX knowledge.conversation_recent;
ALTER POLICY chat_read ON knowledge.conversations USING(
 owner_id=identity.actor() AND NOT archived AND knowledge.in_scope(tenant_id,workspace_id));
DROP TRIGGER protect_original ON knowledge.versions;
DROP FUNCTION knowledge.protect_original();
DROP INDEX knowledge.artifact_version_generation,knowledge.jobs_tenant_backlog;
ALTER TABLE knowledge.jobs DROP CONSTRAINT job_fence_state;
ALTER TABLE knowledge.artifacts DROP CONSTRAINT artifact_structure_anchor,DROP CONSTRAINT artifact_generation_anchor;
COMMIT;
