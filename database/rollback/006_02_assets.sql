BEGIN;
SET LOCAL lock_timeout='3s';
REVOKE USAGE ON SCHEMA assets FROM axios_runtime;
REVOKE ALL ON assets.registry,assets.mentions FROM axios_runtime;
DROP FUNCTION assets.resolve_mention(uuid,text,text);
DROP POLICY evidenced_asset ON assets.registry;
DROP POLICY reviewed_evidence ON assets.mentions;
-- Keep data, keys and deletion FKs. Without policies or grants the saved schema is closed.
ALTER SCHEMA assets RENAME TO assets_006a_saved;
COMMIT;
