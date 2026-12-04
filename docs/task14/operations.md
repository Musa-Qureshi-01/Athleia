# Run Data Intelligence locally

The optional Compose file uses the existing **axios** project. It creates a dedicated metadata PostgreSQL database, OpenMetadata search index, migration job, OpenMetadata server and Axios adapter. The catalog database and search index have independent persistence and no published ports. Administrative API and adapter listeners publish on loopback. The migration job must exit successfully before OpenMetadata starts.

```powershell
python infra/release/prepare-metadata-fixture.py
docker compose --env-file tmp/task14/metadata.env -f infra/compose.data-intelligence.yml --profile data-intelligence up -d --build
```

Use `tmp/task14/metadata.env` and the generated `tmp/task14/jwt/` for disposable local keys. OpenMetadata Basic Auth has an initial bootstrap administrator. Sign in to the loopback native OpenMetadata operator UI and rotate the initial password before adding any source or opening the service to other users. The generated admin password is a rotation target. The server's initial account and private signing key stay outside Axios user flows. [Official Basic Auth setup](https://docs.open-metadata.org/v2.0.x/deployment/security/basic-auth)

Apply migration `014_01_data_intelligence.sql` with the existing reviewed migration runner. Use a migration-role session to grant `data-intelligence` in `access.application_entitlements` to the chosen organizational tenant. New and existing organizations start without the entitlement. Configure `AXIOS_METADATA_ORIGINS` on the adapter to map that tenant UUID to its dedicated OpenMetadata origin. Configure the matching `AXIOS_SERVICE_KEY_METADATA`, `AXIOS_METADATA_SERVICE_URL` and existing `AXIOS_CONNECT_ENCRYPTION_KEY` in the Gateway's server-side environment. The fixture generator creates a placeholder tenant. Replace it with the actual authorized organizational tenant UUID before onboarding a local workspace.

An organization administrator registers the assigned instance from the Data Intelligence Overview. Each member connects an OpenMetadata personal access token for the same work email and under a non-admin role with the required read permissions. Manage connector credentials, profiling, data-quality checks, lineage normalization and schedules in OpenMetadata. Use source-specific read permissions and a separate native ingestion identity.

Use the supported OpenMetadata orchestrator in managed environments. The local optional sync profile uses the same pinned CLI for operator-authored `*.ingest.yaml` workflows, one at a time with a ten-minute deadline. It retries failed ingestion at the next scheduled interval. Use mounted configuration and reference the OpenMetadata ingestion-pipeline identity for native status when configured. The local sync worker joins the dedicated metadata network. Place any connector egress on an explicitly approved network.

```powershell
$env:AXIOS_METADATA_WORKFLOWS_DIR = (Resolve-Path tmp/task14/approved-workflows).Path
docker compose -f infra/compose.data-intelligence-sync.yml --profile data-intelligence-sync up -d
```

The isolated verification corpus and CLI recipes are under `tests/release/task14/`. The native ingestion image is `docker.getcollate.io/openmetadata/ingestion:2.0.10`. The PostgreSQL and ClickHouse fixture sources use synthetic data and a separate Compose file. No source database listener is published by that file. [PostgreSQL connector](https://docs.open-metadata.org/v2.0.x/connectors/database/postgres) · [ClickHouse connector](https://docs.open-metadata.org/v2.0.x/connectors/database/clickhouse)

To suspend an organization, remove its entitlement. To suspend the adapter, stop the optional service. Ordinary Axios search, conversation and Voice do not consult that process. Back up the catalog database and source configuration using the OpenMetadata runbook. Rebuild its search index with the upstream tooling after restoration. Preserve the Axios encryption key separately from PostgreSQL backups and expire connected user tokens in the upstream service when needed.

Task 14A verified the native quality CLI using a protected workflow with `serviceConnections` and a SELECT-only source identity. See [current evidence and limitations](../task14a/platform.md).
