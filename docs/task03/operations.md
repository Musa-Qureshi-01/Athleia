# Deployment, migration and service contracts

## Deployment and recovery

1. Inventory the target with a read-only catalog login. Record table counts for all legacy tables, current grants including column grants, schema exposure in Supabase, direct database users, publication settings, views and executable RPCs. The eight SQLite files available in this checkout contained zero tables. The remote Supabase project's effective roles, exposed views, RPCs and records were unavailable for inspection.
2. Take a restorable database snapshot and a schema-and-grants dump. Quiesce legacy identity writes. Rehearse on a restored copy. Use PostgreSQL 14 or later for date_bin. Keep the six new schemas off the Data API exposed-schema list. Review any existing exposed views or SECURITY DEFINER RPCs that reference legacy records.
3. As the migration administrator apply 003_01_foundation.sql, 003_02_authority.sql, 003_03_runtime.sql and 003_04_legacy.sql in order with psql -v ON_ERROR_STOP=1 -f. Each file commits atomically. Record its version and checksum in the deployment's migration ledger. Resume at the first unapplied file following failure. Use a narrowly privileged NOLOGIN schema owner for the objects and definer routines. The administrator must be able to create the axios_runtime group or arrange its creation beforehand.
4. Create a separate database LOGIN inheriting only axios_runtime, with no superuser, BYPASSRLS, role creation, schema ownership or migration-role membership. Supply its direct PostgreSQL connection in AXIOS_RUNTIME_DSN. Server-side credentials use the deployment secret store. Pass a private Redis endpoint in AXIOS_REDIS_URL. Use TLS for remote PostgreSQL, Redis and upstream connections. The trusted gateway may set transaction-local principal and tenant settings. Giving an untrusted SQL client that login would give it the same authority.
5. Set WORKOS_ORGANIZATIONAL_CLIENT_ID/API_KEY and WORKOS_EVOLUTION_CLIENT_ID/API_KEY using the corresponding full environment variable names. Set WORKOS_REDIRECT_URI to the Console callback registered in both applications. For a non-default issuer mode set WORKOS_ORGANIZATIONAL_ISSUER or WORKOS_EVOLUTION_ISSUER explicitly. Set each realm's AUDIENCE override if a JWT template emits a custom audience. Configure ENVIRONMENT=production and AXIOS_CONSOLE_ORIGINS with the exact HTTPS Console origin. Host the Console and gateway on the same site for the Lax HttpOnly cookie. Point NEXT_PUBLIC_GATEWAY_URL at the gateway. Protected sign-in performs PKCE and checks browser state. After access-token expiry the user signs in again. Refresh tokens are discarded.
6. Configure distinct high-entropy secrets of at least 32 characters for AXIOS_SERVICE_KEY_AUTH, AXIOS_SERVICE_KEY_RETRIEVAL, AXIOS_SERVICE_KEY_ASSISTANT and AXIOS_SERVICE_KEY_INGESTION. Give each upstream only its own key. Give the gateway the dispatch keys. Other upstreams default to closed. Keep the port network private. Configure AXIOS_OPERATOR_KEY only for operator monitoring. Run with the repository root on PYTHONPATH and install gateway/requirements.txt plus the respective application's dependencies. Business services retain their own existing application database connections. Use separate application DB logins with table-specific privileges. Grant the public intake worker INSERT on its three form tables. Precreate its tables with the legacy schema when using PostgreSQL.
7. Run database/validate_foundation.sql with the migration inspector and runtime identities. Run the integration suite on a disposable cluster. Cut over the gateway and Console together. Existing local/guest tokens require a fresh WorkOS sign-in. Confirm with real organizational and Evaluation test accounts, including invitation acceptance. A production rollout requires checking the target's actual grants, provider issuer mode and registered redirect URLs.

**Rollback.** Stop new sign-ins and mutations, drain requests and preserve a snapshot of all six schemas, the legacy-link ledger and the audit log. Revert the release traffic to the preceding *closed* maintenance configuration. Keep intake independently available to its restricted worker. Preserve the migrated tables for forward repair or export. If a full database rollback is necessary, restore the pre-cutover snapshot to a separate database, reconcile any successful intake and account mutations since the snapshot, validate and switch the connection. Reapply only reviewed grants. Opening the retired guest issuer or global user routes would invalidate the security boundary.

## Legacy mapping

| Source | Destination and eligibility |
| --- | --- |
| organizational_users | After verified WorkOS organizational sign-in and independent subject evidence, record a legacy link. Re-establish membership through an authorized invitation or documented organizational onboarding. Legacy organization names, email matches and role strings do not confer authority. Local-only users can enroll a password in hosted AuthKit using provider email verification or recovery. |
| evolution_accounts | Preserve source records. The implemented guest issuance path supplied no verified WorkOS subject. Only a separately evidenced historical association with a verified Evaluation principal qualifies for a legacy link. Carry a reviewed display name into previously unset preferences. |
| verification_otps | Retain under the old retention policy. Never transfer OTPs or their hashes into the new identity model. |
| demo_requests, career_applications, contact_inquiries | Keep records and identifiers. Submit through the gateway. External direct table grants are removed. |
| Historical app resources | Preserve IDs and history. Task 04 needs reviewed tenant and workspace mapping before exposing old records. |

Use database/reviewed_backfill.py with a CSV containing source_table,source_id,issuer,subject,evidence_ref. A reconciliation operator must establish the provider association independently and record the evidence reference. Run with AXIOS_MIGRATION_DSN on a restored copy first. The default transaction rolls back. Pass --apply for an approved migration. Conflicting mappings fail the batch. New principals and personal tenants are created only through verified provider exchange. Old demo query counts represented individual guest sessions and have no reliable account-wide usage period.

## Authorization and route matrix

Route contracts below are relative to /api/v1. Organization ID is never accepted as proof of membership. The optional X-Workspace-Selection header selects from tenancy.available() for the current principal. A missing selection defaults to the first authorized tenant ordered by UUID. Context returns the available memberships, principal ID, realm, tenant, workspace, account or organization ID, role, effective permissions, applications, remaining budget, session validity and policy version.

| Method and path | Caller | Contract |
| --- | --- | --- |
| GET auth/{realm}/authorize | Public, IP authentication limit | state and S256 challenge query parameters. Returns provider URL. |
| POST auth/{realm}/callback | Public, IP authentication limit | code and PKCE verifier. Exchange checks verified email, subject and application. Sets a short-lived HttpOnly session cookie and returns realm. |
| GET auth/context, POST auth/logout | Either authenticated realm | Resolve context or revoke the registered sid. Existing JWT expiry bounds external provider revocation latency. |
| POST organizations | Organizational principal | name and provisioning_key UUID. Provision company, owner, settings, tenant, workspace and allowances in one transaction. |
| POST organizations/invitations | Owner or Admin | email, role. Returns a one-time secret for private delivery. Only its digest is persisted. Admin may invite Member or Viewer. |
| POST organizations/invitations/accept | Organizational principal | token. Verified provider email must match the invitation, which expires after seven days. Locks the invitation and consumes it exactly once. |
| GET organizations/members | Owner or Admin | Scoped principal ID, role and active status rows. |
| PATCH organizations/members/{principal_id} | Owner or Admin | role and active. Owner is immutable through this API. Admin cannot manage other Admins. Revocation takes effect on the next request. |
| GET, PUT organizations/settings | Owner or Admin | Read or atomically replace name, preferences, active state, query_limit and search_enabled. Only the Owner can archive. Administrative recovery handles reactivation of archived organizations. |
| GET organizations/audit | Owner or Admin | Most recent 100 events in the authorized tenant. |
| GET, PUT account/preferences | Active Evaluation account | Read or replace the owner's preference object, with an audit event on write. |
| POST retrieve/search, POST assistant/chat | Either realm with query.run and respective entitlement | UUID Idempotency-Key required. Charge admission before proxying. |
| GET assistant/models, assistant/conversations, assistant/conversations/{id} | Either realm with assistant entitlement | Personal history is scoped by internal principal and tenant. Reads of conversation detail also check the owner in the assistant repository. |
| GET ingest/documents, POST ingest/documents/upload | Either realm with documents entitlement | List workspace documents. Upload requires documents.upload and an ingestion rate check. |
| POST forms/demo, forms/career, forms/contact | Public, IP limited | Forward only to authenticated intake upstream. Private intake listing is unavailable. |
| GET / | Public liveness | Minimal gateway status. |
| GET /__gateway/{health,routes,metrics,circuit-breakers} | Platform operator | Dedicated operator credential. Customer roles cannot grant this right. |
| Private upstream HTTP and WebSocket | Internal | Per-service credential for HTTP. Private WebSockets closed. Health probes return minimal status. |
| Swagger, ReDoc, OpenAPI | Development only | Both ENVIRONMENT=development and AXIOS_DEV_DOCS=1 required. Customer-facing production documentation is disabled. |
| Unlisted methods and paths | Closed | Task 04 will add further routes after resource isolation checks. |

| Operation | Owner | Admin | Member | Viewer | Evaluation |
| --- | --- | --- | --- | --- | --- |
| Workspace, entitled library and personal conversation reads | Yes | Yes | Yes | Yes | Own tenant |
| Query and upload with entitlement | Yes | Yes | Yes | No | Own allowance |
| Directory, audit, policies | Yes | Yes | No | No | No |
| Invite or change Members and Viewers | Yes | Yes | No | No | No |
| Assign or revoke Admin | Yes | No | No | No | No |
| Remove or transfer Owner | No | No | No | No | No |
| Archive organization | Yes | No | No | No | No |
| Personal account preferences | No | No | No | No | Yes |

## Usage and dependency failure

The existing requirements establish 50 queries and an eight-hour guest session. The implemented interpretation preserves the eight-hour duration as successive account-owned windows anchored to tenant creation. Signing in again cannot reset them. An admitted search or chat consumes one unit. Listing, navigation and ingestion do not consume query units. Billing at admission includes an upstream failure after admission. A duplicate key with the same request returns 409 and cannot dispatch another expensive call. Reuse with different content also returns 409. No response bodies are cached. Events and increments commit together after locking the tenant's policy row. The default organization policy is 10,000 queries per eight hours and can be changed by authorized administrators.

Redis atomically increments expiring per-IP, principal, account and tenant keys. AI, ingestion and administrative operations have additional buckets. The rate policy table contains explicit thresholds and durations. Redis failure or missing PostgreSQL state returns 503 before the operation runs. Budget exhaustion returns 429 and preserves both account and session. The gateway forwards only sanitized transport headers, its generated request identifier, verified ownership context and a per-service credential. Runtime RLS and narrowly granted functions protect foundation mutations. Resource services scope their own records before reading or writing them.


## Personal accounts and organization onboarding

Open http://localhost:3000/login for personal sign-in and signup. The Organization account link opens http://localhost:3000/login/organization in a new tab. The two flows use distinct WorkOS application client IDs and API-key settings. Personal accounts continue to use the historical evaluation realm identifier in storage. They own a personal workspace and receive no organization role. Configure Google and GitHub for the personal WorkOS application and Google for the organization application if those options are offered.

Organization onboarding starts with Get a demo. A platform operator verifies the first owner's identity in the WorkOS directory. Using the database migration owner, the operator runs a transaction with a fresh UUID in the axios.request PostgreSQL setting, binds the reviewed organizational WorkOS issuer, subject and verified email with identity.bind_session, and calls organizations.provision for that principal. Use a unique synthetic session ID and revoke it with identity.logout in the same transaction. Retain the request ID for review. Subsequent organization members receive a private, email-bound invitation link from the organization administrator. They sign in with the invited address. An active organization membership is required before the gateway sets an organization session cookie.

The development gateway accepts AXIOS_RUNTIME_DSN and AXIOS_REDIS_URL from its process environment or gateway-local .env. The local Docker services use PostgreSQL on loopback port 55483 and Redis on 56383. Local secrets remain in ignored files.
