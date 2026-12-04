# Foundation data dictionary
The schema owner applies the DDL. Domain owners below are the only application authorities. Every table enables RLS. An absent policy or grant denies direct access. PK columns are non-null; other columns without NOT NULL or generated constraints may be null. All unqualified FK deletion actions are NO ACTION. No runtime login has DELETE on foundation tables. Natural codes and compound relationship keys supplement UUID entity identifiers. Timestamped events use PostgreSQL timestamptz. Catalog and relationship rows without timestamp columns inherit lifecycle from their owner or are seeded constants. Unique constraints and primary keys create their own indexes. Additional indexes are listed below their tables.

## identity.auth_realms

Identity authority. Fixed realm vocabulary seeded by migration. Runtime has no direct table access.

```sql
CREATE TABLE identity.auth_realms (realm text PRIMARY KEY CHECK (realm IN ('organizational','evaluation')));
```

## identity.principals

Identity authority. Persistent internal identity; active=false disables session resolution. Runtime may read its own row.

```sql
CREATE TABLE identity.principals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), realm text NOT NULL REFERENCES identity.auth_realms,
 email text NOT NULL, active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (id,realm)
);
```

## identity.external_identities

Identity authority. Immutable provider binding. A verified callback can create a mapping once. Runtime resolves subjects through functions.

```sql
CREATE TABLE identity.external_identities (
 realm text NOT NULL, issuer text NOT NULL, subject text NOT NULL,
 principal_id uuid NOT NULL, PRIMARY KEY (realm,issuer,subject),
 FOREIGN KEY (principal_id,realm) REFERENCES identity.principals(id,realm)
);
```

## identity.sessions

Identity authority. Tracks provider sid, expiry and explicit revocation. The callback binds the session to its principal. Runtime has no raw token or direct writes.

```sql
CREATE TABLE identity.sessions (
 realm text NOT NULL, sid text NOT NULL, principal_id uuid NOT NULL, expires_at timestamptz NOT NULL,
 revoked boolean NOT NULL DEFAULT false, PRIMARY KEY (realm,sid),
 FOREIGN KEY (principal_id,realm) REFERENCES identity.principals(id,realm)
);
```

## organizations.organizations

Organizational Service. The owner can archive a company. Policy changes increment policy_version. Provisioning keys are scoped to the originating principal.

```sql
CREATE TABLE organizations.organizations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL CHECK (length(name) BETWEEN 1 AND 160),
 created_by uuid NOT NULL REFERENCES identity.principals, provisioning_key uuid NOT NULL, UNIQUE(created_by,provisioning_key),
 active boolean NOT NULL DEFAULT true, policy_version bigint NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT now()
);
```

## access.roles

Access administration. Seeded organizational role catalog. No platform role. Runtime reads effective grants through the role-permission matrix.

```sql
CREATE TABLE access.roles (role text PRIMARY KEY);
```

## access.permissions

Access administration. Stable operation vocabulary. Migration-owned and private.

```sql
CREATE TABLE access.permissions (permission text PRIMARY KEY);
```

## access.role_permissions

Access administration. Each row grants exactly one operation to one role. Runtime can read the matrix. Deployment administrator changes the vocabulary.

```sql
CREATE TABLE access.role_permissions (
 role text REFERENCES access.roles, permission text REFERENCES access.permissions, PRIMARY KEY(role,permission)
);
```

## organizations.memberships

Organizational Service. Active or revoked membership. Only the Organizational Service can assign the seeded roles. The owner is immutable. Directory reads require members.read.

```sql
CREATE TABLE organizations.memberships (
 organization_id uuid REFERENCES organizations.organizations, principal_id uuid NOT NULL,
 realm text GENERATED ALWAYS AS ('organizational'::text) STORED,
 role text NOT NULL REFERENCES access.roles, active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (organization_id,principal_id),
 FOREIGN KEY (principal_id,realm) REFERENCES identity.principals(id,realm)
);
CREATE INDEX memberships_by_principal ON organizations.memberships(principal_id) WHERE active;
CREATE UNIQUE INDEX one_owner ON organizations.memberships(organization_id) WHERE role='owner';
```

## organizations.organization_settings

Organizational Service. Flexible, non-authoritative preferences. Read and replace require organization.manage for the selected organization.

```sql
CREATE TABLE organizations.organization_settings (
 organization_id uuid PRIMARY KEY REFERENCES organizations.organizations, preferences jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(preferences)='object')
);
```

## organizations.invitations

Organizational Service. Pending until accepted or expired. The single-use token digest and recipient email remain private. Issuance and acceptance create audit entries.

```sql
CREATE TABLE organizations.invitations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations.organizations,
 email text NOT NULL, role text NOT NULL REFERENCES access.roles CHECK(role <> 'owner'),
 token_hash text UNIQUE NOT NULL, expires_at timestamptz NOT NULL, accepted_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX invitations_by_org ON organizations.invitations(organization_id);
```

## consumer.accounts

Consumer service. Persistent Evaluation classification and plan. Suspended and closed accounts have no workspace access. Internal maintenance must advance updated_at when account fields change.

```sql
CREATE TABLE consumer.accounts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), principal_id uuid NOT NULL UNIQUE,
 realm text GENERATED ALWAYS AS ('evaluation'::text) STORED,
 classification text NOT NULL DEFAULT 'evaluation' CHECK(classification='evaluation'),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended','closed')),
 plan text NOT NULL DEFAULT 'evaluation', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(principal_id,realm) REFERENCES identity.principals(id,realm)
);
```

## consumer.account_preferences

Consumer service. Current preference object. Runtime has SELECT and column-limited UPDATE with matching ownership checks on the old and new row.

```sql
CREATE TABLE consumer.account_preferences (
 account_id uuid PRIMARY KEY REFERENCES consumer.accounts, preferences jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(preferences)='object')
);
```

## tenancy.tenants

Tenancy authority. A company or personal account owns one tenant. Owner records stay retained on deactivation. Runtime resolves access through tenancy.available().

```sql
CREATE TABLE tenancy.tenants (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid UNIQUE REFERENCES organizations.organizations,
 account_id uuid UNIQUE REFERENCES consumer.accounts, created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(num_nonnulls(organization_id,account_id)=1)
);
```

## tenancy.workspaces

Tenancy authority. Workspace provisioning is atomic with its parent tenant. Scoped SELECT requires live tenant access. Direct client writes denied.

```sql
CREATE TABLE tenancy.workspaces (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenancy.tenants,
 name text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(tenant_id,id)
);
```

## access.applications

Access administration. Stable application slugs. Migration-owned catalog.

```sql
CREATE TABLE access.applications (slug text PRIMARY KEY);
```

## access.application_entitlements

Access administration. Row presence enables an application for the specified tenant. Scoped reads, privileged provisioning and audited policy changes.

```sql
CREATE TABLE access.application_entitlements (
 tenant_id uuid REFERENCES tenancy.tenants, application text REFERENCES access.applications, PRIMARY KEY(tenant_id,application)
);
```

## governance.usage_policies

Governance service. Limit and window duration per tenant. Reads and writes through scoped operations. Evaluation uses 50 over 28,800 seconds.

```sql
CREATE TABLE governance.usage_policies (
 tenant_id uuid PRIMARY KEY REFERENCES tenancy.tenants, query_limit integer NOT NULL CHECK(query_limit>=0),
 window_seconds integer NOT NULL CHECK(window_seconds>0)
);
```

## governance.usage_counters

Governance service. Durable consumption per tenant and window. Written only by the serialized admission operation.

```sql
CREATE TABLE governance.usage_counters (
 tenant_id uuid REFERENCES governance.usage_policies, window_start timestamptz NOT NULL, used integer NOT NULL DEFAULT 0 CHECK(used>=0),
 PRIMARY KEY(tenant_id,window_start)
);
```

## governance.usage_events

Governance service. Immutable admission ledger and replay key. Stores a digest of the request, never the query text. Restrictive composite FKs bind the window and workspace.

```sql
CREATE TABLE governance.usage_events (
 tenant_id uuid NOT NULL, workspace_id uuid NOT NULL, request_key uuid NOT NULL, operation text NOT NULL, fingerprint text NOT NULL,
 window_start timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(tenant_id,request_key),
 FOREIGN KEY(tenant_id,workspace_id) REFERENCES tenancy.workspaces(tenant_id,id),
 FOREIGN KEY(tenant_id,window_start) REFERENCES governance.usage_counters
);
```

## governance.audit_events

Governance service. Append-only admitted or denied operations with a request UUID. Tenant may be null during onboarding. Authorized organization administrators can read their own tenant records.

```sql
CREATE TABLE governance.audit_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor uuid NOT NULL, realm text NOT NULL,
 tenant_id uuid REFERENCES tenancy.tenants, operation text NOT NULL, target text NOT NULL, outcome text NOT NULL,
 request_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(actor,realm) REFERENCES identity.principals(id,realm)
);
CREATE INDEX audit_tenant_time ON governance.audit_events(tenant_id,created_at DESC);
```

## governance.rate_limit_policies

Governance service. Per-category fixed-window configuration. Runtime reads policies; changes require deployment administration. Redis owns transient counts.

```sql
CREATE TABLE governance.rate_limit_policies (
 category text PRIMARY KEY, max_requests integer NOT NULL CHECK(max_requests>0), seconds integer NOT NULL CHECK(seconds>0)
);
```

## identity.legacy_links

Migration administrator. Immutable reviewed links preserve provenance. Ordinary clients have no read or write grant.

```sql
CREATE TABLE identity.legacy_links (
 source_table text NOT NULL CHECK(source_table IN ('organizational_users','evolution_accounts')),
 source_id text NOT NULL, realm text NOT NULL, principal_id uuid NOT NULL,
 evidence_ref text NOT NULL CHECK(length(evidence_ref)>0), linked_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(source_table,source_id), FOREIGN KEY(principal_id,realm) REFERENCES identity.principals(id,realm),
 CHECK((source_table='organizational_users')=(realm='organizational'))
);
```
