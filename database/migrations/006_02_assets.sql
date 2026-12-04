BEGIN;
SET LOCAL lock_timeout='3s';
DO $install$
BEGIN
 IF to_regnamespace('assets') IS NOT NULL THEN
   RAISE EXCEPTION 'assets schema already installed or occupied';
 ELSIF to_regnamespace('assets_006a_saved') IS NOT NULL THEN
   -- Only the migrator can create this reserved schema. Roll forward with the original table OIDs.
   ALTER SCHEMA assets_006a_saved RENAME TO assets;
 ELSE
   CREATE SCHEMA assets;
   CREATE TABLE assets.registry (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     tenant_id uuid NOT NULL, workspace_id uuid NOT NULL,
     site_key text COLLATE "C" NOT NULL CHECK(site_key ~ '^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$'),
     asset_key text COLLATE "C" NOT NULL CHECK(asset_key ~ '^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$'),
     created_at timestamptz NOT NULL DEFAULT now(),
     UNIQUE(tenant_id,workspace_id,site_key,asset_key), UNIQUE(tenant_id,workspace_id,id),
     FOREIGN KEY(tenant_id,workspace_id) REFERENCES tenancy.workspaces(tenant_id,id));
   CREATE TABLE assets.mentions (
     entity_id uuid PRIMARY KEY, tenant_id uuid NOT NULL, workspace_id uuid NOT NULL, asset_id uuid NOT NULL,
     reviewer_id uuid NOT NULL REFERENCES identity.principals, reviewed_at timestamptz NOT NULL DEFAULT now(),
     FOREIGN KEY(tenant_id,workspace_id,entity_id) REFERENCES knowledge.entities(tenant_id,workspace_id,id) ON DELETE CASCADE,
     FOREIGN KEY(tenant_id,workspace_id,asset_id) REFERENCES assets.registry(tenant_id,workspace_id,id));
   CREATE INDEX mentions_asset ON assets.mentions(asset_id);
   ALTER TABLE assets.registry ENABLE ROW LEVEL SECURITY;
   ALTER TABLE assets.mentions ENABLE ROW LEVEL SECURITY;
 END IF;
END $install$;

REVOKE ALL ON SCHEMA assets FROM PUBLIC;
CREATE POLICY reviewed_evidence ON assets.mentions FOR SELECT TO axios_runtime USING (
 tenant_id=(SELECT tenancy.selected()) AND workspace_id=(SELECT knowledge.space())
 AND EXISTS(SELECT FROM knowledge.entities n WHERE n.id=entity_id));
CREATE POLICY evidenced_asset ON assets.registry FOR SELECT TO axios_runtime USING (
 tenant_id=(SELECT tenancy.selected()) AND workspace_id=(SELECT knowledge.space())
 AND EXISTS(SELECT FROM assets.mentions m WHERE m.asset_id=registry.id));

CREATE FUNCTION assets.resolve_mention(mention uuid,site text,local_key text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE t uuid:=tenancy.selected(); w uuid:=knowledge.space(); evidence_id uuid; canonical uuid; bound uuid;
BEGIN
 PERFORM knowledge.require_writer();
 IF NOT (access.allowed('organization.manage') OR access.allowed('account.manage')) OR NOT EXISTS
 (SELECT FROM access.application_entitlements WHERE tenant_id=t AND application='documents') THEN
   RAISE insufficient_privilege;
 END IF;
 -- Serialize with document activation and purge, and recheck live access after acquiring the lock.
 SELECT e.evidence INTO evidence_id FROM knowledge.entities e JOIN knowledge.chunks c ON c.id=e.evidence
 JOIN knowledge.versions v ON v.id=c.version_id JOIN knowledge.documents d ON d.id=v.document_id
 WHERE (e.tenant_id,e.workspace_id,e.id)=(t,w,mention) AND e.kind='identifier'
 AND knowledge.live_chunk(e.evidence) FOR NO KEY UPDATE OF d;
 IF NOT FOUND OR NOT knowledge.live_chunk(evidence_id) THEN RAISE insufficient_privilege; END IF;
 INSERT INTO assets.registry(tenant_id,workspace_id,site_key,asset_key) VALUES(t,w,site,local_key)
 ON CONFLICT (tenant_id,workspace_id,site_key,asset_key) DO NOTHING;
 SELECT id INTO STRICT canonical FROM assets.registry WHERE (tenant_id,workspace_id,site_key,asset_key)=(t,w,site,local_key);
 INSERT INTO assets.mentions(entity_id,tenant_id,workspace_id,asset_id,reviewer_id)
 VALUES(mention,t,w,canonical,identity.actor()) ON CONFLICT(entity_id) DO NOTHING;
 IF FOUND THEN PERFORM governance.record('asset.mention.reviewed',mention::text); END IF;
 SELECT asset_id INTO STRICT bound FROM assets.mentions WHERE entity_id=mention;
 IF bound<>canonical THEN RAISE EXCEPTION 'Mention already assigned' USING ERRCODE='AX409'; END IF;
 RETURN canonical;
END $$;
REVOKE ALL ON FUNCTION assets.resolve_mention(uuid,text,text) FROM PUBLIC;
GRANT USAGE ON SCHEMA assets TO axios_runtime;
GRANT SELECT ON assets.registry,assets.mentions TO axios_runtime;
GRANT EXECUTE ON FUNCTION assets.resolve_mention(uuid,text,text) TO axios_runtime;
COMMIT;
