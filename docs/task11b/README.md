# Task 11B service ownership and verification

For current release packaging, health probes and data-plane placement, see the [Task 12 architecture](../task12/architecture.md).

The console uses the scoped Axios gateway as a modular backend for connectors, issues and notifications. Each domain has an explicit route owner and PostgreSQL write contract. They share the existing WorkOS session, gateway admission checks, database pool and background runtime. No extra process credentials or service-to-service HTTP calls are needed for these three modules.

## Reconciliation

| Capability | Runtime owner | Implementation and tested boundaries |
| --- | --- | --- |
| Enterprise Integration Service | Gateway module `shared/integrations/connectors.py` and adapters in `shared/integrations/providers.py` | GitHub and Drive read-only connections, PKCE and one-time OAuth callbacks, encrypted credentials, refresh, health timestamps, revocation, bounded operator-triggered synchronization and external resource mapping. OAuth, provider lifecycle and synchronization are owned by the connector module. |
| Data Intelligence | Optional private `services/data-intelligence-service/` and Integration Service module `shared/integrations/metadata.py` | OpenMetadata catalog, lineage, quality and governance. Integration Service owns scoped registration and encrypted user credentials. The dedicated OpenMetadata instance owns the native catalog and workflows. [Task 14](../task14/README.md) |
| MCP Gateway and workflow execution | `services/mcp-service` on port 8011 and `shared/integrations/routes.py` at the API Gateway | Streamable HTTP discovery and four typed read tools use verified grants. Workflows delegate synchronization to the connector service and issue creation to Issues. Writes require human approval bound to the operation arguments. |
| Issues & Requests | `shared/workspace_services/issues.py` on the gateway | Persistent tickets, active-member assignment, priority and revision-fenced status transitions, comments, immutable indexed document-version attachment, activity and governance audit. Canonical asset, maintenance, compliance and Assistant links are checked under source ACLs. Assistant-linked tickets are private. |
| Notification Center | `shared/workspace_services/notifications.py` on the gateway and `delivery.py` in the existing worker | Recipient-scoped in-app inbox, read markers, event preferences, status notifications, SMTP opt-in, durable queue leases, capped retries, deduplication and delivery state with attempt count. Domain triggers publish transactionally. |

Connector endpoints retain `/api/v1/integrations` paths. The public API Gateway mounts the connector and MCP/workflow routers separately. The MCP process has no connector credentials or database login. Both integration routes and Assistant-generated tickets use the established security boundary and data model.

Maintenance anomaly cards, asset profiles and compliance assessment cards now open reviewed issue drafts with selected source IDs. Drafting requires the existing write permission, and creation remains an explicit form submission. The API revalidates referenced sources in the selected workspace. Ticket status changes notify the reporter and current assignee. The new event follows the same email preferences and dispatch queue as existing events. Activity shows status, priority and assignment changes from the new migration onward.

## Repository inventory

The inventory checks the root architecture and Console documents, the master ERD, migrations through Task 11, gateway allowlists, application entry points, the Compose/supervisor configuration and the Console route registry. The top-level repository documentation supplies the baseline for early platform and Console work. Later task reports cover identity through workflows.

| Repository directory or runtime | Active responsibility and limits |
| --- | --- |
| `client` | Public website, WorkOS entry pages and permission-aware Console. Optional Evaluation runs in a browser-only preview. Several exploratory Console workspaces remain reference or local surfaces. |
| `gateway`, `shared/auth`, `shared/organizational_service` | Active scoped authorization, organizations and personal accounts. The hyphenated `shared/organizational-service` folder contains no implementation. |
| `services/Ingestion-service`, `shared/knowledge` | Ingestion process, PostgreSQL contracts, indexing worker and object storage. Ingestion and retrieval remain backed by the Task 04–06 foundation. |
| `services/retrievel-service` | Retrieval process and existing routes. The gateway routes scoped requests through the authorized knowledge retrieval contract. |
| `services/reasoning-service`, `services/assistant-service` | Reasoning and Assistant processes. Scoped chat and evidence use `shared/knowledge`. The older standalone Groq adapter has a mock fallback. Its mock output is not evidence of live Axios inference. |
| `services/knowledge-service` | Persistent graph projection and private graph worker. Neo4j and extracted evidence are separate from PostgreSQL identity and source authority. |
| `services/maintenance-service`, `services/compliance-service`, `shared/operations` | Private older service entry points plus current tenant-scoped operations routes. The Console uses canonical assets, telemetry assessments and human compliance review. Live sensor feed validation, certified compliance and production RUL remain pending. |
| `services/mcp-service`, `shared/integrations` | Separate transport, workflow and connector ownership described above. The empty `shared/integration-service` folder was a scaffold and is not an entry point. |
| `services/issues-raise-feature`, `shared/workspace_services` | The empty Issues folder contains no implementation. The active issues and notification routes use the gateway module and supported worker. |
| `shared/notification-service` | Legacy SQLite/WebSocket app. Its routes accepted recipient selection and exposed bulk clear operations, so they remain outside the gateway allowlist. Removed from gateway discovery and default Python and Supervisord startup. Source and historical storage are retained. The older private compliance notifier targeted a path this app never handled. |
| `services/voice-service`, `infra/compose.voice.yml` | Loopback Voice API, local speech model and optional Docker LiveKit agent. See the [Voice verification report](../task11/verification.md). |
| `infra/compose.yml`, `run_services.py`, `database` | The `axios` Compose project owns persistent PostgreSQL, Redis and Neo4j. The gateway registers the scoped domain routers, and the local knowledge worker provides durable notification delivery when SMTP is configured. |

## Verification and remaining work

- The foundation, WorkOS, ingestion and retrieval regression suites completed with **57 passed and 9 skipped**. Connector tests exercised OAuth replay, encrypted credentials, expiry and refresh, synchronized-file deduplication, and disconnect using provider doubles. Issues and notification tests exercised cross-tenant reads and assignment, lifecycle races, status events, audit records, approval replay, notification visibility, opt-out, and email lease recovery.
- The Console production build and targeted lint passed. The running local gateway returned HTTP 401 without authentication on Issues, Notifications, Connector Connections and MCP management.
- A separate Chrome smoke test rendered an exact document-version citation and opened a prefilled issue draft linked to a maintenance assessment and canonical asset.
- The Task 11 migrations and additive `012_03_ticket_events.sql` are applied to local PostgreSQL. The [master ERD](../database/master-erd.md), [data dictionary](../database/dictionary.md) and [ownership matrix](../database/ownership.md) describe the deployed tables.
- GitHub and Drive live-account OAuth and synchronization were outside this verification. Automated connector scheduling, shared source-permission mirroring and additional providers remain pending. Synchronization is currently operator-triggered and indexes a private document copy.
- Email uses an SMTP test double in regression testing. External delivery needs SMTP configuration and recipient opt-in. Connected-channel delivery is unavailable. Attachment selection currently accepts one authorized indexed document version per ticket.
- Legacy stores are retained for preservation. There is no automatic import of legacy notifications, assessments or standalone Assistant records into the current scoped domains.

[Task 14A current release availability and verified service surfaces](../task14a/platform.md).
