BEGIN;
SET LOCAL lock_timeout='5s';

INSERT INTO access.applications VALUES ('data-intelligence');
CREATE OR REPLACE FUNCTION tenancy.provision(org uuid, acct uuid, label text) RETURNS uuid
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE t uuid;
BEGIN
 INSERT INTO tenancy.tenants(organization_id,account_id) VALUES(org,acct) RETURNING id INTO t;
 INSERT INTO tenancy.workspaces(tenant_id,name) VALUES(t,label);
 INSERT INTO access.application_entitlements SELECT t,slug FROM access.applications WHERE slug<>'data-intelligence';
 INSERT INTO governance.usage_policies VALUES(t,CASE WHEN acct IS NULL THEN 10000 ELSE 50 END,28800);
 RETURN t;
END $$;

CREATE TABLE integrations.metadata_connections (
 tenant_id uuid NOT NULL, workspace_id uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,workspace_id),
 FOREIGN KEY(tenant_id,workspace_id) REFERENCES tenancy.workspaces(tenant_id,id) ON DELETE CASCADE
);

CREATE FUNCTION integrations.metadata_allowed(t uuid,w uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT knowledge.in_scope(t,w) AND access.allowed('workspace.read')
 AND EXISTS(SELECT FROM tenancy.available() WHERE tenant_id=t AND organization_id IS NOT NULL)
 AND EXISTS(SELECT FROM access.application_entitlements WHERE tenant_id=t AND application='data-intelligence')
$$;
REVOKE ALL ON FUNCTION integrations.metadata_allowed(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION integrations.metadata_allowed(uuid,uuid) TO axios_runtime;

CREATE TABLE integrations.metadata_credentials (
 tenant_id uuid NOT NULL, workspace_id uuid NOT NULL,
 principal_id uuid NOT NULL REFERENCES identity.principals(id) ON DELETE CASCADE,
 ciphertext bytea NOT NULL CHECK(octet_length(ciphertext) BETWEEN 80 AND 12000),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,workspace_id,principal_id),
 FOREIGN KEY(tenant_id,workspace_id) REFERENCES integrations.metadata_connections(tenant_id,workspace_id) ON DELETE CASCADE
);

CREATE TABLE integrations.metadata_asset_links (
 tenant_id uuid NOT NULL, workspace_id uuid NOT NULL, metadata_id uuid NOT NULL, asset_id uuid NOT NULL,
 PRIMARY KEY(tenant_id,workspace_id,metadata_id,asset_id),
 FOREIGN KEY(tenant_id,workspace_id) REFERENCES integrations.metadata_connections(tenant_id,workspace_id) ON DELETE CASCADE,
 FOREIGN KEY(tenant_id,workspace_id,asset_id) REFERENCES assets.registry(tenant_id,workspace_id,id) ON DELETE CASCADE
);
ALTER TABLE integrations.metadata_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE integrations.metadata_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE integrations.metadata_asset_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY metadata_connection_read ON integrations.metadata_connections FOR SELECT TO axios_runtime
 USING(integrations.metadata_allowed(tenant_id,workspace_id));
CREATE POLICY metadata_connection_add ON integrations.metadata_connections FOR INSERT TO axios_runtime
 WITH CHECK(integrations.metadata_allowed(tenant_id,workspace_id) AND access.allowed('organization.manage'));
CREATE POLICY metadata_connection_remove ON integrations.metadata_connections FOR DELETE TO axios_runtime
 USING(integrations.metadata_allowed(tenant_id,workspace_id) AND access.allowed('organization.manage'));
CREATE POLICY metadata_credential_owner ON integrations.metadata_credentials TO axios_runtime
 USING(integrations.metadata_allowed(tenant_id,workspace_id) AND identity.actor()=principal_id)
 WITH CHECK(integrations.metadata_allowed(tenant_id,workspace_id) AND identity.actor()=principal_id);
CREATE POLICY metadata_asset_read ON integrations.metadata_asset_links FOR SELECT TO axios_runtime
 USING(integrations.metadata_allowed(tenant_id,workspace_id) AND EXISTS(SELECT FROM assets.registry WHERE id=asset_id));
CREATE POLICY metadata_asset_add ON integrations.metadata_asset_links FOR INSERT TO axios_runtime
 WITH CHECK(integrations.metadata_allowed(tenant_id,workspace_id) AND access.allowed('organization.manage')
 AND EXISTS(SELECT FROM assets.registry WHERE id=asset_id));
CREATE POLICY metadata_asset_remove ON integrations.metadata_asset_links FOR DELETE TO axios_runtime
 USING(integrations.metadata_allowed(tenant_id,workspace_id) AND access.allowed('organization.manage'));
GRANT SELECT,INSERT,DELETE ON integrations.metadata_connections,integrations.metadata_asset_links TO axios_runtime;
GRANT SELECT,INSERT,UPDATE(ciphertext,updated_at),DELETE ON integrations.metadata_credentials TO axios_runtime;
COMMIT;
