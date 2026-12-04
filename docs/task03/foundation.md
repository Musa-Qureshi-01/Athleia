# Task 03 implementation record

## Existing state before migrations

The root service launcher loads .env and supplies the database URL to multiple services. The active local URLs are SQLite. Supabase connection settings also exist. The legacy ORM creates tables at startup and falls back to SQLite for an absent URL or a URL containing neon. No versioned SQL migrations were present. The PostgreSQL bootstrap lists ordinary public tables and indexes, with no tenant ownership FKs, RLS policies or restricted runtime grants. Effective grants on a hosted Supabase project require a separate catalog inspection. No production data was inspected.

```mermaid
erDiagram
 documents ||--o{ document_versions : versions
 documents ||--o{ processing_jobs : jobs
 reasoning_session ||--o{ reasoning_trace : traces
 knowledge_packages ||--o{ knowledge_documents : contents
 compliance_scans ||--o{ compliance_findings : results
 equipment_health ||--o{ maintenance_findings : findings
 equipment_health ||--o{ maintenance_telemetry : measurements
 conversations ||--o{ messages : contains
 messages ||--o{ message_tool_calls : tools
 messages ||--o{ message_citations : cites
 messages ||--o{ message_feedback : ratings
```

Standalone legacy tables include organizational_users, evolution_accounts, verification_otps, demo_requests, career_applications, contact_inquiries, retrieval_vector_index, retrieval_bm25_index, retrieval_search_audit, knowledge_relationships, knowledge_audit_logs, user_preferences and notifications. See supabase_schema.sql for the exact keys and indexes. The verification user ID is an indexed string without a user FK. The organizational service directory was empty. The organizational auth module performed unscoped user administration.

```mermaid
flowchart LR
 A[B2B password] --> B[WorkOS password or local bcrypt]
 C[B2B AuthKit code] --> D[WorkOS exchange and email lookup]
 B --> E[Axios HS256 access and refresh]
 D --> E
 F[B2C Evaluation form] --> G[Anonymous session ID and HS256 token]
 G --> H[Best effort evolution_accounts insert and process-local counter]
 F --> I[Browser preview on backend failure]
```

The organizational register handler set verified flags directly. The OTP handlers returned success without validating a code. The callback created a local password with a shared placeholder. Legacy role strings and organization labels do not establish membership. The separate Evolution WorkOS client existed but the issuing route never invoked it. Both legacy JWT signers supplied built-in default secrets. The gateway forwarded undeclared authorization contexts and the Console included a direct service fallback. The old 50-query budget was per 8-hour guest session. No independent calendar reset or complete list of charged HTTP routes was found.

## Existing authorization dependencies

The organizational middleware consumed a custom HS256 JWT and mapped a global role through the legacy RBAC module. The Evolution middleware used its separate HS256 issuer and scope. The assistant also parsed its own token configuration and could construct a development administrator when no bearer was provided. Its enterprise-search adapter constructed a mock credential. Intake included unscoped listing endpoints. The old gateway registered the auth prefix but did not register the forms and user-administration prefixes. These paths had independent trust assumptions.

Ingestion and retrieval consumed X-Tenant-ID with a default. Assistant conversation queries used the user_id column. Other application services lacked an authoritative tenancy join. The launcher passed shared environment settings to child processes. No active frontend Supabase table client or Supabase service-role key usage was identified in the inspected source. Hosted grants, existing views and actual service login privileges remain deployment checks. The new gateway accepts only inventoried routes and never sends a browser cookie or bearer token to an upstream. Cross-service assistant tools remain disabled until they can carry verified resource context.

## Decisions and target model

Public OpenID discovery was requested for each configured application on December 2, 2026. The client IDs and configured API key values differ. Both documents returned the same client-scoped default issuer, identifying a shared WorkOS environment and underlying directory. Code exchange uses the selected application's credential pair. Realm and issuer participate in the subject key. Client binding is required when accepting tokens across the common trust boundary. The environment's configured issuer mode can override the discovered default. [Applications](https://workos.com/docs/authkit/applications) · [Modeling](https://workos.com/docs/authkit/modeling-your-app) · [Sessions](https://workos.com/docs/authkit/sessions)

WorkOS owns login, verified email and provider sessions. Axios owns product organizations, memberships, roles, invitations and entitlements. Directory and WorkOS role claims never grant Axios privileges. There is no writable WorkOS mirror or webhook sync. A verified organizational principal can create a *new* workspace. Joining an existing organization requires an invitation. A verified Evaluation principal receives a private account on first sign-in. [Memberships](https://workos.com/docs/authkit/users-organizations) · [Role sources](https://workos.com/docs/authkit/roles-and-permissions)

```mermaid
erDiagram
 auth_realms ||--o{ principals : scopes
 principals ||--o{ external_identities : maps
 principals ||--o| accounts : evaluation
 principals ||--o{ memberships : organizational
 organizations ||--o{ memberships : authorizes
 roles ||--o{ memberships : assigns
 roles ||--o{ role_permissions : includes
 permissions ||--o{ role_permissions : defines
 organizations ||--o{ invitations : issues
 organizations ||--|| organization_settings : configures
 accounts ||--|| account_preferences : configures
 organizations |o--o| tenants : owns
 accounts |o--o| tenants : owns
 tenants ||--o{ workspaces : contains
 tenants ||--o{ application_entitlements : receives
 applications ||--o{ application_entitlements : grants
 tenants ||--o{ usage_policies : limits
 tenants ||--o{ usage_counters : consumes
 tenants ||--o{ usage_events : records
 tenants |o--o{ audit_events : scopes
```

```mermaid
flowchart LR
 Org[Organization AuthKit application] --> Verify[Code exchange and signed WorkOS session]
 Eval[Evaluation AuthKit application] --> Verify
 Verify --> Map[Realm + issuer + subject]
 Map --> B2B[Active membership and organization]
 Map --> B2C[Active individual account]
 B2B --> OrgTenant[Organization tenant and workspace]
 B2C --> Personal[Personal tenant and workspace]
```

A single private PostgreSQL foundation is authoritative. UUIDs identify entities, composite FKs bind realms and tenant resources, and tenant ownership uses exclusive FKs. Ordinary operations run with restricted grants and transaction-local context. Service endpoints retain responsibility for resource queries. [Constraints](https://www.postgresql.org/docs/current/ddl-constraints.html) · [Row security](https://www.postgresql.org/docs/current/ddl-rowsecurity.html) · [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Data API grants](https://supabase.com/docs/guides/api/securing-your-api)

The gateway admits explicitly classified methods and paths. Tenant context comes from the principal's active access records. Unmigrated services remain restricted where they cannot enforce resource ownership. [OWASP authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) · [OWASP API security](https://owasp.org/projects/api-security-project/)

