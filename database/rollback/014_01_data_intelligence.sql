BEGIN;
DROP TABLE integrations.metadata_asset_links,integrations.metadata_credentials,integrations.metadata_connections;
DROP FUNCTION integrations.metadata_allowed(uuid,uuid);
DELETE FROM access.application_entitlements WHERE application='data-intelligence';
DELETE FROM access.applications WHERE slug='data-intelligence';
CREATE OR REPLACE FUNCTION tenancy.provision(org uuid, acct uuid, label text) RETURNS uuid
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE t uuid;
BEGIN
 INSERT INTO tenancy.tenants(organization_id,account_id) VALUES(org,acct) RETURNING id INTO t;
 INSERT INTO tenancy.workspaces(tenant_id,name) VALUES(t,label);
 INSERT INTO access.application_entitlements SELECT t,slug FROM access.applications;
 INSERT INTO governance.usage_policies VALUES(t,CASE WHEN acct IS NULL THEN 10000 ELSE 50 END,28800);
 RETURN t;
END $$;
COMMIT;
