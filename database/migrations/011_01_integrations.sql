BEGIN;
SET LOCAL lock_timeout='5s';
CREATE SCHEMA integrations;
REVOKE ALL ON SCHEMA integrations FROM PUBLIC;
GRANT USAGE ON SCHEMA integrations TO axios_runtime;

CREATE FUNCTION integrations.own(t uuid,w uuid,p uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT p=identity.actor() AND knowledge.in_scope(t,w) AND EXISTS(
   SELECT FROM tenancy.available() WHERE tenant_id=t AND organization_id IS NOT NULL)
$$;
REVOKE ALL ON FUNCTION integrations.own(uuid,uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION integrations.own(uuid,uuid,uuid) TO axios_runtime;

CREATE TABLE integrations.mcp_servers (
 id text PRIMARY KEY, label text NOT NULL, transport text NOT NULL CHECK(transport='streamable_http')
);
INSERT INTO integrations.mcp_servers VALUES ('axios','Axios Knowledge Tools','streamable_http');
CREATE TABLE integrations.mcp_grants (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, workspace_id uuid NOT NULL,
 owner_id uuid NOT NULL REFERENCES identity.principals(id), server_id text NOT NULL REFERENCES integrations.mcp_servers(id),
 digest text NOT NULL UNIQUE CHECK(digest ~ '^[0-9a-f]{64}$'), session_id text NOT NULL,
 issuer text NOT NULL, subject text NOT NULL,
 tools text[] NOT NULL CHECK(cardinality(tools) BETWEEN 1 AND 4),
 expires_at timestamptz NOT NULL, revoked_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(tenant_id,workspace_id) REFERENCES tenancy.workspaces(tenant_id,id)
);
CREATE INDEX mcp_grants_owner ON integrations.mcp_grants(tenant_id,workspace_id,owner_id,created_at DESC);
CREATE FUNCTION integrations.resolve_grant(fingerprint text)
RETURNS TABLE(id uuid,tenant_id uuid,workspace_id uuid,owner_id uuid,issuer text,subject text,session_id text,tools text[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT g.id,g.tenant_id,g.workspace_id,g.owner_id,g.issuer,g.subject,g.session_id,g.tools
 FROM integrations.mcp_grants g
 WHERE g.digest=fingerprint AND g.server_id='axios' AND g.revoked_at IS NULL AND g.expires_at>now()
 AND identity.session_actor('organizational',g.issuer,g.subject,g.session_id)=g.owner_id
$$;
REVOKE ALL ON FUNCTION integrations.resolve_grant(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION integrations.resolve_grant(text) TO axios_runtime;
GRANT SELECT ON integrations.mcp_servers TO axios_runtime;
ALTER TABLE integrations.mcp_grants ENABLE ROW LEVEL SECURITY;
CREATE POLICY grant_owner ON integrations.mcp_grants TO axios_runtime
 USING(integrations.own(tenant_id,workspace_id,owner_id))
 WITH CHECK(integrations.own(tenant_id,workspace_id,owner_id) AND expires_at<=now()+interval '1 hour');
GRANT SELECT(id,tenant_id,workspace_id,owner_id,server_id,tools,expires_at,revoked_at,created_at),
 INSERT,UPDATE(revoked_at) ON integrations.mcp_grants TO axios_runtime;

CREATE TABLE integrations.oauth_flows (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL,workspace_id uuid NOT NULL,
 owner_id uuid NOT NULL REFERENCES identity.principals(id),
 provider text NOT NULL CHECK(provider IN ('github','google-drive')),
 target text NOT NULL CHECK(length(target) BETWEEN 1 AND 400), session_id text NOT NULL,
 nonce_digest text NOT NULL UNIQUE, secret bytea NOT NULL,
 consumed boolean NOT NULL DEFAULT false, expires_at timestamptz NOT NULL DEFAULT now()+interval '10 minutes',
 FOREIGN KEY(tenant_id,workspace_id) REFERENCES tenancy.workspaces(tenant_id,id)
);
CREATE INDEX oauth_owner_expiry ON integrations.oauth_flows(owner_id,expires_at);
CREATE TABLE integrations.credentials (
 source_id uuid PRIMARY KEY, tenant_id uuid NOT NULL,workspace_id uuid NOT NULL,
 owner_id uuid NOT NULL REFERENCES identity.principals(id),
 ciphertext bytea NOT NULL, expires_at timestamptz NOT NULL, last_verified timestamptz,
 FOREIGN KEY(tenant_id,workspace_id,source_id) REFERENCES knowledge.sources(tenant_id,workspace_id,id)
);
CREATE TABLE integrations.runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL,workspace_id uuid NOT NULL,
 owner_id uuid NOT NULL REFERENCES identity.principals(id), request_id uuid NOT NULL,
 steps jsonb NOT NULL CHECK(jsonb_typeof(steps)='array' AND jsonb_array_length(steps) BETWEEN 1 AND 4),
 next_step integer NOT NULL DEFAULT 0 CHECK(next_step BETWEEN 0 AND 4),
 receipts jsonb NOT NULL DEFAULT '[]' CHECK(jsonb_typeof(receipts)='array' AND jsonb_array_length(receipts)<=4),
 state text NOT NULL DEFAULT 'ready' CHECK(state IN ('ready','awaiting_approval','completed','cancelled')),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,workspace_id,owner_id,request_id), UNIQUE(tenant_id,workspace_id,id),
 FOREIGN KEY(tenant_id,workspace_id) REFERENCES tenancy.workspaces(tenant_id,id)
);
CREATE INDEX runs_owner ON integrations.runs(tenant_id,workspace_id,owner_id,created_at DESC);
CREATE TABLE integrations.approvals (
 tenant_id uuid NOT NULL,workspace_id uuid NOT NULL,run_id uuid NOT NULL,
 owner_id uuid NOT NULL REFERENCES identity.principals(id), step integer NOT NULL CHECK(step BETWEEN 0 AND 3),
 argument_digest text NOT NULL CHECK(argument_digest ~ '^[0-9a-f]{64}$'),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '10 minutes', consumed boolean NOT NULL DEFAULT false,
 PRIMARY KEY(run_id,step), FOREIGN KEY(tenant_id,workspace_id,run_id) REFERENCES integrations.runs(tenant_id,workspace_id,id)
);
DO $$
DECLARE relation text;
BEGIN
 FOREACH relation IN ARRAY ARRAY['oauth_flows','credentials','runs','approvals'] LOOP
  EXECUTE format('ALTER TABLE integrations.%I ENABLE ROW LEVEL SECURITY',relation);
  EXECUTE format('CREATE POLICY caller_scope ON integrations.%I TO axios_runtime
    USING(integrations.own(tenant_id,workspace_id,owner_id)) WITH CHECK(integrations.own(tenant_id,workspace_id,owner_id))',relation);
 END LOOP;
END $$;
GRANT SELECT,INSERT,UPDATE(consumed),DELETE ON integrations.oauth_flows TO axios_runtime;
GRANT SELECT,INSERT,UPDATE(ciphertext,expires_at,last_verified),DELETE ON integrations.credentials TO axios_runtime;
GRANT SELECT,INSERT,UPDATE(next_step,receipts,state) ON integrations.runs TO axios_runtime;
GRANT SELECT,INSERT,UPDATE(argument_digest,expires_at,consumed) ON integrations.approvals TO axios_runtime;

CREATE POLICY connector_source_insert ON knowledge.sources FOR INSERT TO axios_runtime WITH CHECK(
 integrations.own(tenant_id,workspace_id,owner_id) AND access.allowed('organization.manage')
 AND connector IN ('github','google-drive'));
CREATE POLICY connector_source_update ON knowledge.sources FOR UPDATE TO axios_runtime
 USING(integrations.own(tenant_id,workspace_id,owner_id) AND access.allowed('organization.manage'))
 WITH CHECK(integrations.own(tenant_id,workspace_id,owner_id) AND access.allowed('organization.manage'));
GRANT INSERT,UPDATE(state,checkpoint,last_success,updated_at) ON knowledge.sources TO axios_runtime;
CREATE POLICY connector_mapping_insert ON knowledge.external_resources FOR INSERT TO axios_runtime WITH CHECK(
 knowledge.doc_access(document_id,true) AND access.allowed('organization.manage')
 AND EXISTS(SELECT FROM knowledge.sources s WHERE s.id=source_id));
CREATE POLICY connector_mapping_update ON knowledge.external_resources FOR UPDATE TO axios_runtime
 USING(knowledge.doc_access(document_id,true) AND access.allowed('organization.manage')
 AND EXISTS(SELECT FROM knowledge.sources s WHERE s.id=source_id))
 WITH CHECK(knowledge.doc_access(document_id,true) AND access.allowed('organization.manage')
 AND EXISTS(SELECT FROM knowledge.sources s WHERE s.id=source_id));
GRANT INSERT, UPDATE(revision) ON knowledge.external_resources TO axios_runtime;

-- Existing policies retain their function binding. Mapped copies require this fresh, owner-only lease.
CREATE OR REPLACE FUNCTION knowledge.doc_access(d uuid, manage boolean DEFAULT false)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT FROM knowledge.documents x WHERE id=d AND knowledge.in_scope(tenant_id,workspace_id)
 AND lifecycle!='deleted' AND (lifecycle='active' OR manage)
 AND (collection_id IS NULL OR knowledge.collection_access(collection_id))
 AND (creator=identity.actor() OR (NOT manage AND (visibility IN ('workspace','collection') OR EXISTS(
 SELECT FROM knowledge.grants g JOIN tenancy.available() a ON a.tenant_id=g.tenant_id WHERE g.document_id=d
 AND (g.principal_id=identity.actor() OR g.org_role=a.role)))))
 AND (NOT EXISTS(SELECT FROM knowledge.external_resources e WHERE e.document_id=d) OR (
   x.creator=identity.actor() AND (manage OR EXISTS(
   SELECT FROM knowledge.external_resources e JOIN integrations.credentials c ON c.source_id=e.source_id
   JOIN knowledge.sources s ON s.id=e.source_id
   WHERE e.document_id=d AND c.owner_id=identity.actor() AND s.state='ready' AND c.expires_at>now()
   AND c.last_verified>now()-interval '15 minutes')))))
$$;
CREATE INDEX connector_document_lookup ON knowledge.external_resources(document_id);
COMMIT;
