# Task 03 implementation report

Axios now provisions two account types against one PostgreSQL foundation. Verified organizational principals enter workspaces through active Axios memberships. Verified Evaluation principals receive private accounts, personal tenants and durable allowances. Public discovery for the two configured WorkOS client IDs returned the same environment-scoped issuer. Matching emails or provider subjects across realms produce distinct internal principals.

## Deliverables

- The [audit and architecture decisions](foundation.md) contain the existing-state ERD, observed authentication flows, identity-authority decisions, target ERD and official references.
- The [data dictionary](data-dictionary.md) covers the 23 foundation tables, their constraints and indexes, owner, lifecycle, deletion and access rules.
- The [deployment and recovery guide](operations.md) contains the gateway and organizational API contracts, role matrix, quota decisions, migration ordering, legacy mapping, backfill requirements and rollback procedure.
- The [Task 04 handoff](task04.md) specifies future resource relationships, composite keys, access and retention requirements.

## Verification on December 2, 2026

The combined backend suite passed **53 tests** with Python 3.12, PostgreSQL 18 and a disposable Redis 7 container. Four migrations ran on an empty database and a second database created from supabase_schema.sql with representative organizational, guest and intake records. An ordinary LOGIN inheriting axios_runtime exercised the policies and procedures. The migration login exercised constraint checks independently of RLS.

| Check | Observed result |
| --- | --- |
| Separate identities and provisioning | Repeated bindings returned the same principal within a realm. Identical email and subject in opposite realms produced distinct principals. Both realm/application mismatch directions were rejected. |
| Account ownership and context | Organization A/B and Personal A/B could only select their authorized tenants. B2C membership, invalid tenant ownership and cross-workspace event references failed at the database. |
| Organization governance | Owner and Admin restrictions, self-role changes, permission escalation, revoked membership, invitation replay and scoped audit reads were checked against PostgreSQL. |
| Runtime grants and pooling | The runtime login could update its own preference record. A cross-account update affected zero rows. Direct security-table mutations failed. The same connection saw zero workspaces after its transaction ended. |
| Quota and persistence | Eight concurrent admissions with one key consumed one unit. Another 54 distinct attempts admitted 49. Following a PostgreSQL restart and pool recreation the first account remained at zero and a different account retained all 50. |
| HTTP and dependency failure | Verified signed application claims, optional/custom audience, production cookie flags, session revocation, route classification, database-backed contexts, Redis rejection, missing Redis/database configuration, service credentials, header replacement and blocked production docs. |
| Legacy preservation | The representative legacy rows survived. Reviewed backfill was idempotent. A guest row lacking an independently verified Evaluation mapping was rejected. |
| Console and service assembly | Next.js production build succeeded with 56 prerendered pages. Nine upstream FastAPI applications imported with the private service boundary installed. The builds reported the existing social-preview metadataBase warning. |

Run the suite with the repository root and gateway on PYTHONPATH, PostgreSQL binaries on PATH, gateway/requirements.txt installed, and AXIOS_TEST_REDIS_URL pointing to a disposable Redis database. Execute `python -m pytest tests/foundation tests/test_workos_auth.py gateway/tests -q -o asyncio_mode=auto`. The fixture bootstraps and removes its own password-protected PostgreSQL cluster. The Redis integration test is skipped if its test URL is absent.

WorkOS metadata discovery used the actual configured public client IDs. Automated sign-in tests substituted the provider exchange and signing keys and used real signed JWTs. Interactive provider login, production issuer overrides, deployed RLS privileges and shared-database cutover require verification in the target environment. No live customer identities were provisioned. Full end-to-end LLM generation and indexing of historical application data were outside this verification.

## Modified file inventory

Paths are relative to the repository. This list covers Task 03 changes in a working tree that already contained Console and landing-page edits.

| Area | Files |
| --- | --- |
| PostgreSQL and migration tools | database/migrations/003_01_foundation.sql, 003_02_authority.sql, 003_03_runtime.sql, 003_04_legacy.sql; database/reviewed_backfill.py; database/validate_foundation.sql |
| Shared identity and organization authority | shared/auth/foundation/provider.py, store.py, limits.py, routes.py; shared/organizational_service/router.py; shared/service_boundary.py; shared/auth/__init__.py, config.py, db.py, main.py |
| Gateway and orchestration | gateway/app/policy/authority.py; gateway/app/main.py, middleware/request_id.py, proxy/engine.py; gateway/config/services.yaml, requirements.txt, run.py; run_services.py |
| Service entry points | app/main.py under services/Ingestion-service, assistant-service, compliance-service, knowledge-service, maintenance-service, reasoning-service, retrievel-service and shared/notification-service |
| Resource integration | services/Ingestion-service/app/api/v1/upload.py; services/retrievel-service/app/api/v1/search.py; services/assistant-service/app/core/security.py and app/agent/nodes.py |
| Console sign-in and data contracts | client/app/login/page.tsx, app/auth/callback/page.tsx; client/lib/foundation.ts, auth.ts, api.ts, console-api.ts, console-registry.ts, corpus-store.ts |
| Console screens and labels | client/app/workspace/layout.tsx, page.tsx, admin/page.tsx, assistant/page.tsx, documents/page.tsx, search/page.tsx, settings/page.tsx; client/components/workspace/ConsoleDialog.tsx; client/components/layouts/HeaderNav.tsx; client/sections/ValuePropositionSection.tsx |
| Tests | tests/test_workos_auth.py; tests/foundation/conftest.py, test_foundation.py, test_gateway.py, test_cutover.py |
| Documentation | docs/task03/foundation.md, data-dictionary.md, operations.md, task04.md, report.md; docs/console/implementation.md |

The Evaluation allowance is an explicit product interpretation of the legacy eight-hour session. Fifty admitted search or chat requests are available in each account-anchored eight-hour window. Hosted sign-in replaces legacy local credential fallback. Existing verified users must sign in again. Shared or production database changes require the deployment steps in the operations guide.

