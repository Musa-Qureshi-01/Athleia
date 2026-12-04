# Deployment, security and recovery

Use the [Task 12 release runbook](../task12/runbooks.md) for the checksummed migration runner, disposable restore rehearsal and rollback sequence.

Task 13 adds `013_01_authenticated_ingress.sql` after `012_03_ticket_events.sql`. It inserts the credential-bearing edge policy idempotently. It has no table lock requirement beyond the existing policy row insertion. Older gateways ignore the new row, so leaving it in place is safe during binary rollback. [Task 13 runbook](../task13/runbook.md)

## Migration history

| Version | Dependency and changes |
| --- | --- |
| 003_01_foundation | Creates the identity, organization, consumer, RBAC, tenancy and governance tables and constraints. |
| 003_02_authority | Adds verified session binding, scope selection, provisioning, membership and authorization functions. |
| 003_03_runtime | Installs restricted runtime policies, quota and administration operations and grants. |
| 003_04_legacy | Preserves existing identities and intake, adds reviewed identity links and removes direct public/client grants. |
| 004_01_resources | Adds the knowledge authority, scoped documents and collections, chunks, graph observations and private conversations. |
| 004_02_lifecycle | Installs upload, ACL and lifecycle operations, historical message access and PostgreSQL cosine scoring. |
| 004_03_processing | Adds fenced SKIP LOCKED workers, retry, purge and active-evidence policies. |
| 004_04_contracts | Adds sources, external mappings, conversation ordering, cancellation and resource lookup indexes. |
| 004_05_provenance | Adds model lifecycle, page projection, artifact anchors and queue monitoring. |
| 005_01_ingestion | Adds parser structure, per-revision index generations, parent chunks, embedding reuse and atomic publication. |
| 006_01_evidence | Validates artifact-generation foreign keys, structure anchors and job fences, protects immutable original metadata, aligns the conversation index with last activity, adds artifact and admission indexes, and publishes a security-invoker view. |
| 006_02_assets | Installs the scoped registry and reviewed evidence bindings. An empty installation creates two tables. Roll-forward from a 006A downgrade reuses both saved tables and their original IDs. |
| 008_01_graph | Installs the restricted graph worker role, durable revision queue, review policy, snapshot and lease functions. Enqueues existing indexed documents for a Graphify backfill. |
| 008_02_cutover | Requires the backfill watermarks to be current before retiring the legacy relationship builder. Retains occurrence IDs and archived edges. |
| 009_01_evaluation_intake | Adds the private evaluation intake table and write-only function. Evaluation workspace data lives in browser tab storage. |
| 010_01_operations | Adds organization-scoped telemetry, maintenance and compliance schemas, application entitlements and RLS. |
| 010_02_assessment_evidence | Records assessment input observation IDs and estimated trends. |
| 011_01_integrations | Adds the governed MCP registry, expiring grants, encrypted authorization, workflow checkpoints and approvals. Enables private synchronized document access checks. |

On populated installations, start the graph worker and finish the backfill between the two Task 08 migrations. See the [graph operations guide](../task08/operations.md). The Task 06A downgrade sequence applies to a database at the Task 06A schema level.

Scripts under database/migrations run once in lexical order as the migration owner. Previous migration files are unchanged. Task 06 retrieval originally shipped on the Task 05 schema. The 006 prefix here is the first physical schema change after Task 05.

1. Inventory the target using read-only catalog access. Compare the legacy table population, grants, default privileges, Supabase exposed schemas, roles, constraint validity and index definitions to the [dictionary](dictionary.md). Record counts for principals, memberships, tenants, document versions, chunks by generation, jobs and citations. Reserve the assets and assets_006a_saved schema names for this migration.
2. Rehearse against a restored copy. Apply through 005 first. Run [the preflight](../../database/validate_006a.sql) with a role that sees all rows. Each count must be zero. Investigate any mismatched anchor against its original parser receipt and index generation. Preserve the suspect records until provenance can be verified. The migration aborts on inconsistent history and does no automatic repair.
3. Apply 006_01 then 006_02 with psql ON_ERROR_STOP enabled and migration logging. Each file has its own transaction and a three-second lock acquisition timeout. The first file validates existing rows and builds three ordinary indexes. Index construction blocks writers on those tables until commit. Measure lock and scan duration on a populated copy, drain active publishers or schedule a write window for large installations. A timeout rolls the file back cleanly. Verify indexes are valid, constraints validated and the expected RLS policies present before deploying the new gateway. Old services can run against the upgraded schema.
4. Roll the gateway and worker deployments, retaining their existing login groups. Verify a personal and an organizational search, a document preview, a refusal from the other tenant, an idempotent review mapping and an indexing round trip. Capture query plans and queue lag at deployment cardinalities.
5. For an application rollback, return to the Task 06 binaries first. Schema downgrade is optional. For a full downgrade, drain new callers and execute [006_02 down](../../database/rollback/006_02_assets.sql) then [006_01 down](../../database/rollback/006_01_evidence.sql). Asset data stays in an ungranted saved schema with RLS enabled and no policies. Evidence deletion still cascades to its bindings while the old application runs. The old API cannot see the new binding. Reapply both forward scripts to restore it. No rows are dropped or reconstructed.

## Access and transaction model

Only the migrator owns schemas and tables. Service logins have no superuser, BYPASSRLS, CREATEROLE, CREATEDB, schema ownership, or broad built-in read/write roles. The gateway validates its login, resolves the verified session and sets transaction-local principal, tenant, workspace and request context. These settings represent the gateway's trusted assertion. Never distribute this login to a browser, plugin, or independently administered service. A future service receives a separate credential and scoped functions or uses the owning service API. The new asset domain has no direct runtime or worker table mutation grants. Review uses a SECURITY DEFINER function with a fixed search path, explicit permission checks and a document lock. The read view executes with invoker privileges. PostgreSQL owners and superusers are operational trust boundaries. [PostgreSQL row security](https://www.postgresql.org/docs/18/ddl-rowsecurity.html)

One review transaction binds an occurrence, resolves or inserts its canonical UUID, and audits the first assignment. The scoped natural key and single binding per occurrence arbitrate concurrent retries. A losing conflicting assignment rolls back fully. Index publication locks the document, verifies the uploader, live job lease and embedding-model profile, inserts chunks/artifacts and updates both activation pointers within the transaction. Historical evidence remains available to its authorized readers. Assets do not acquire authority over the source documents.

The shared gateway pool uses 0–12 connections per process and a four-second acquisition timeout. It releases transaction-local scope on commit or rollback. Index workers use separate connections and bounded worker concurrency. Size max_connections using the sum of gateway replicas × pool maximum, peak workers, maintenance and monitoring connections, and reserved recovery headroom. Increasing gateway concurrency alone cannot increase database capacity. Monitor pool waiters, lock waits, active scans, transaction age, dead tuples, WAL archive lag and queue age. Keep model inference and network calls outside write transactions wherever supported. The existing retrieval read transaction can span query embedding/reranking; its per-process concurrency and time budgets constrain this exposure.

## Retention and recovery

Task 11 uses `012_01_workspace_services.sql`, `012_02_notification_delivery.sql`, and `012_03_ticket_events.sql`. Apply them in order. The third migration adds recipient-scoped issue status events and captures changes to priority and assignment without rebuilding previous ticket history. See the [service reconciliation](../task11b/README.md).

| Data | Retention, deletion and recovery |
| --- | --- |
| Originals and active index | Private object storage retains immutable bytes at the registered backend and version-specific locator. PostgreSQL owns lifecycle, scope, digest and activation. Archive closes discovery. Delete closes access immediately and enqueues idempotent purge. Monitor failed purges until storage and derived cleanup complete. |
| Evidence, chat and assets | Reindexing preserves earlier chunks for citations. Purge redacts affected messages, removes citations, derived chunks/artifacts/graph observations and their asset bindings. An unreferenced registry ID remains dormant. There is no automatic asset retirement or key recycling. Define reviewed retention/legal-hold policies before pruning historical generations or identifiers. |
| Quotas, audit and delivery | Keep request keys through the contractual replay horizon and backups needed for recovery. Archive old audit/usage windows under the tenant's retention policy. Removal must respect the ledger's counter FKs. No new automatic retention job ships here. |
| Derived data and secrets | Redis contains transient rate/cache state. Search indexes and embeddings can be rebuilt from originals using the recorded model and parser artifacts. Preserve the exact published generations in backup when historical citations must survive. Keep connector credentials in the external vault and restore its references independently. |

For production, coordinate encrypted PostgreSQL base backups and continuous WAL archiving with versioned object-storage backups, model artifacts, roles/grants and vault reference recovery. Monitor the last successful archive and test restore onto an isolated network. Choose a recovery timestamp within the retained object history, restore database roles and ownership, then verify scope counts, source hashes, generation pointers, leased jobs, citations, permission revocation and credential access. Resume workers only after verifying object availability. Restore Redis rate limits according to policy without reconstructing authoritative membership or quotas from cache. Define and rehearse deployment-specific RPO/RTO with the operator. The automated test covers a logical restore in a disposable cluster. Production WAL replay and remote-object restoration remain operational drills. [PostgreSQL point-in-time recovery](https://www.postgresql.org/docs/18/continuous-archiving.html) · [PostgreSQL constraint validation and locking](https://www.postgresql.org/docs/18/sql-altertable.html)
