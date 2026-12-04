BEGIN;
DO $$ BEGIN
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='axios_runtime') THEN
  CREATE ROLE axios_runtime NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
 ELSIF EXISTS (SELECT FROM pg_roles WHERE rolname='axios_runtime' AND (rolsuper OR rolbypassrls OR rolcreaterole OR rolcanlogin)) THEN
  RAISE EXCEPTION 'Unsafe existing axios_runtime role';
 END IF;
END $$;
CREATE SCHEMA identity;
CREATE SCHEMA organizations;
CREATE SCHEMA consumer;
CREATE SCHEMA access;
CREATE SCHEMA tenancy;
CREATE SCHEMA governance;

CREATE TABLE identity.auth_realms (realm text PRIMARY KEY CHECK (realm IN ('organizational','evaluation')));
INSERT INTO identity.auth_realms VALUES ('organizational'),('evaluation');
CREATE TABLE identity.principals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), realm text NOT NULL REFERENCES identity.auth_realms,
 email text NOT NULL, active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (id,realm)
);
CREATE TABLE identity.external_identities (
 realm text NOT NULL, issuer text NOT NULL, subject text NOT NULL,
 principal_id uuid NOT NULL, PRIMARY KEY (realm,issuer,subject),
 FOREIGN KEY (principal_id,realm) REFERENCES identity.principals(id,realm)
);
CREATE TABLE identity.sessions (
 realm text NOT NULL, sid text NOT NULL, principal_id uuid NOT NULL, expires_at timestamptz NOT NULL,
 revoked boolean NOT NULL DEFAULT false, PRIMARY KEY (realm,sid),
 FOREIGN KEY (principal_id,realm) REFERENCES identity.principals(id,realm)
);
CREATE TABLE organizations.organizations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL CHECK (length(name) BETWEEN 1 AND 160),
 created_by uuid NOT NULL REFERENCES identity.principals, provisioning_key uuid NOT NULL, UNIQUE(created_by,provisioning_key),
 active boolean NOT NULL DEFAULT true, policy_version bigint NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE access.roles (role text PRIMARY KEY);
INSERT INTO access.roles VALUES ('owner'),('admin'),('member'),('viewer');
CREATE TABLE access.permissions (permission text PRIMARY KEY);
INSERT INTO access.permissions VALUES ('workspace.read'),('documents.upload'),('query.run'),('members.read'),('members.manage'),('organization.manage'),('audit.read'),('policies.manage');
CREATE TABLE access.role_permissions (
 role text REFERENCES access.roles, permission text REFERENCES access.permissions, PRIMARY KEY(role,permission)
);
INSERT INTO access.role_permissions SELECT role,permission FROM access.roles CROSS JOIN access.permissions
WHERE role IN ('owner','admin') OR permission='workspace.read' OR (role='member' AND permission IN ('query.run','documents.upload'));
CREATE TABLE organizations.memberships (
 organization_id uuid REFERENCES organizations.organizations, principal_id uuid NOT NULL,
 realm text GENERATED ALWAYS AS ('organizational'::text) STORED,
 role text NOT NULL REFERENCES access.roles, active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (organization_id,principal_id),
 FOREIGN KEY (principal_id,realm) REFERENCES identity.principals(id,realm)
);
CREATE INDEX memberships_by_principal ON organizations.memberships(principal_id) WHERE active;
CREATE UNIQUE INDEX one_owner ON organizations.memberships(organization_id) WHERE role='owner';
CREATE TABLE organizations.organization_settings (
 organization_id uuid PRIMARY KEY REFERENCES organizations.organizations, preferences jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(preferences)='object')
);
CREATE TABLE organizations.invitations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations.organizations,
 email text NOT NULL, role text NOT NULL REFERENCES access.roles CHECK(role <> 'owner'),
 token_hash text UNIQUE NOT NULL, expires_at timestamptz NOT NULL, accepted_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX invitations_by_org ON organizations.invitations(organization_id);
CREATE TABLE consumer.accounts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), principal_id uuid NOT NULL UNIQUE,
 realm text GENERATED ALWAYS AS ('evaluation'::text) STORED,
 classification text NOT NULL DEFAULT 'evaluation' CHECK(classification='evaluation'),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended','closed')),
 plan text NOT NULL DEFAULT 'evaluation', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(principal_id,realm) REFERENCES identity.principals(id,realm)
);
CREATE TABLE consumer.account_preferences (
 account_id uuid PRIMARY KEY REFERENCES consumer.accounts, preferences jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(preferences)='object')
);
CREATE TABLE tenancy.tenants (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid UNIQUE REFERENCES organizations.organizations,
 account_id uuid UNIQUE REFERENCES consumer.accounts, created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(num_nonnulls(organization_id,account_id)=1)
);
CREATE TABLE tenancy.workspaces (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenancy.tenants,
 name text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(tenant_id,id)
);
CREATE TABLE access.applications (slug text PRIMARY KEY);
INSERT INTO access.applications VALUES ('console'),('search'),('documents'),('assistant');
CREATE TABLE access.application_entitlements (
 tenant_id uuid REFERENCES tenancy.tenants, application text REFERENCES access.applications, PRIMARY KEY(tenant_id,application)
);
CREATE TABLE governance.usage_policies (
 tenant_id uuid PRIMARY KEY REFERENCES tenancy.tenants, query_limit integer NOT NULL CHECK(query_limit>=0),
 window_seconds integer NOT NULL CHECK(window_seconds>0)
);
CREATE TABLE governance.usage_counters (
 tenant_id uuid REFERENCES governance.usage_policies, window_start timestamptz NOT NULL, used integer NOT NULL DEFAULT 0 CHECK(used>=0),
 PRIMARY KEY(tenant_id,window_start)
);
CREATE TABLE governance.usage_events (
 tenant_id uuid NOT NULL, workspace_id uuid NOT NULL, request_key uuid NOT NULL, operation text NOT NULL, fingerprint text NOT NULL,
 window_start timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(tenant_id,request_key),
 FOREIGN KEY(tenant_id,workspace_id) REFERENCES tenancy.workspaces(tenant_id,id),
 FOREIGN KEY(tenant_id,window_start) REFERENCES governance.usage_counters
);
CREATE TABLE governance.audit_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor uuid NOT NULL, realm text NOT NULL,
 tenant_id uuid REFERENCES tenancy.tenants, operation text NOT NULL, target text NOT NULL, outcome text NOT NULL,
 request_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(actor,realm) REFERENCES identity.principals(id,realm)
);
CREATE INDEX audit_tenant_time ON governance.audit_events(tenant_id,created_at DESC);
CREATE TABLE governance.rate_limit_policies (
 category text PRIMARY KEY, max_requests integer NOT NULL CHECK(max_requests>0), seconds integer NOT NULL CHECK(seconds>0)
);
INSERT INTO governance.rate_limit_policies VALUES ('public',120,60),('auth',20,60),('principal',120,60),
 ('organization',600,60),('account',90,60),('personal',90,60),('ai',20,60),('ingestion',10,60),('admin',30,60);
COMMIT;

