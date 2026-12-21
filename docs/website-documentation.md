# AxiosAI documentation maintenance

Public articles live in `client/content/docs`. Navigation order and group names live in `client/content/navigation.json`. The App Router builds the allowlisted slugs under `/docs`. Each article starts with one H1 and a plain-text summary paragraph for metadata. Use simple H2 text for stable anchors. Use internal links to related articles. Previous and next links follow the navigation file.

Use Markdown blockquotes for notes. Fenced `flow` blocks contain a caption followed by alternating node lines and edge labels. A node has kind, title and detail separated by pipes. Use `client`, `module`, `service`, `store`, `file`, `queue` or `external`. Prefix asynchronous edges with `async `. Keep protocol labels explicit. A `related` fence lists destination slugs and short descriptions separated by pipes. A `system` fence branches from the second node to independent destinations. These three fence types are the only custom Markdown conventions to adapt for migration. Never source article content from users at runtime.

After building in `client`, run `node --test tests/docs.test.mjs` to check page coverage, anchors, navigation, assets and common credential patterns in the rendered articles. Verify UI labels in the console and review diagrams against the matching code paths separately.

## Capability inventory

The classifications refer to this checkout and the intended configuration. They do not imply public deployment or live provider verification.

- **Implemented and available with prerequisites** — public documentation, local evaluation and intake, organizational and evaluation authentication, scoped document and collection management, search and suggestions, conversations and citations, issue tracking, notification preferences and delivery, telemetry import, maintenance timelines, compliance review, membership, invitations, policy, audit, and local console preferences. Check `gateway/app/main.py`, `gateway/app/policy/authority.py`, client workspace pages and `tests/foundation` together.
- **Implemented, configuration dependent** — graph projection, hosted or local inference, recorded and realtime speech, file OAuth, MCP tool grants, workflow steps, OpenMetadata, SMTP, S3 and instrumentation. Verify each boundary in the corresponding guide before claiming operational readiness. Older registry lists omit the metadata tools. The tool catalog is authoritative.
- **Implemented but experimental or isolated** — preview-only Investigations, sample packages, local request and voice screens, optional model profiles, service-local agent paths and private standalone processors. The maintenance tools include fixtures and the compliance reader can simulate content. `shared/notification-service` is historical and outside the active gateway. Console Service Directory is descriptive. Evaluation branding, example members and connector selections do not provision an organization.
- **Under development or unverified** — production release qualification, connected sensor feeds, automated remaining-life estimates, and end-to-end package lifecycle through the current gateway. See `docs/task11b/README.md`, `docs/task14b/README.md` and the actual method allowlist. Keep these out of operational instructions.
- **Proposed** — packaged public SDKs, extension and CLI. No release schedule.

### Evaluation library limitation

A local preview session in Chrome rejected the library upload. Compare the scope values in `client/app/workspace/layout.tsx` and `client/lib/corpus-store.ts` before documenting preview library search. The Assistant attachment path works independently.

## Editorial sources

Separate the walkthrough, task guides, implementation explanations and service directory. Keep a checkable result near each task and pair figures with text. Reading references include [Supabase](https://supabase.com/docs), [system architecture](https://supabase.com/docs/guides/getting-started/architecture), [auth architecture](https://supabase.com/docs/guides/auth/architecture), [LangChain](https://docs.langchain.com/), [overview](https://docs.langchain.com/oss/python/langchain/overview), [quickstart](https://docs.langchain.com/oss/python/langchain/quickstart), [LiveKit](https://docs.livekit.io/), [Mintlify](https://www.mintlify.com/docs), [Diátaxis](https://diataxis.fr/). Product behavior comes from this checkout.

## Sitemap and change triggers

Each row identifies the reader's task, illustration or example where helpful, and source paths to review. Product guides target console users. Architecture and service pages target engineers. Integrations and governance target members and administrators. Developer pages target contributors and operators. Troubleshooting spans all groups. Related articles are linked directly in the Markdown.

### Getting started

| Page | Task | Example or diagram | Review when changed |
| --- | --- | --- | --- |
| [Introduction](../client/content/docs/index.md) `/docs` | Choose a starting point and understand the console | navigation |  `client/lib/console-registry.ts` |
| [Quickstart](../client/content/docs/quickstart.md) `/docs/quickstart` | Find a local excerpt in evaluation | sample + screenshot | `client/app/workspace/assistant`, `client/app/workspace/layout.tsx`, `client/lib/corpus-store.ts`, `client/lib/console-api.ts`, `client/app/login/evaluation` |
| [Workspace setup](../client/content/docs/workspaces.md) `/docs/workspaces` | Sign in, select a membership and set preferences | sign-in routes |  `client/lib/foundation.ts`, `client/components/auth/AccountLogin.tsx`, `client/app/workspace/settings` |
| [First source and answer](../client/content/docs/first-source.md) `/docs/first-source` | Index a file and verify a cited reply | worked example |  `client/components/workspace/LiveLibrary.tsx`, `shared/knowledge/chat.py` |

### Product guides

| Page | Task | Example or diagram | Review when changed |
| --- | --- | --- | --- |
| [Documents and sharing](../client/content/docs/documents.md) `/docs/documents` | Publish versions and grant access | — |  `shared/knowledge/objects.py`, `client/components/workspace/LiveLibrary.tsx`, `database/migrations/004_02_lifecycle.sql` |
| [Enterprise Search](../client/content/docs/search.md) `/docs/search` | Choose a method and inspect matches | — |  `client/app/workspace/search`, `shared/knowledge/retrieval.py` |
| [Assistant conversations](../client/content/docs/assistant.md) `/docs/assistant` | Ask follow-ups with context | screenshot |  `client/app/workspace/assistant`, `shared/knowledge/chat.py` |
| [Grounded inquiries](../client/content/docs/intelligence.md) `/docs/intelligence` | Check reasoning against evidence | sample question |  `client/app/workspace/intelligence`, `client/lib/api.ts`, `shared/knowledge/chat.py`, `services/reasoning-service/app/services/reasoning_engine.py` |
| [Knowledge Explorer](../client/content/docs/graph.md) `/docs/graph` | Trace relationships to source passages | — |  `client/components/workspace/KnowledgeExplorer.tsx`, `shared/knowledge/graph.py` |
| [Voice conversations](../client/content/docs/voice.md) `/docs/voice` | Choose between dictation and live audio | — |  `client/components/workspace/VoiceDesk.tsx`, `client/components/workspace/RealtimeVoice.tsx` |
| [Assets and maintenance](../client/content/docs/maintenance.md) `/docs/maintenance` | Record an equipment event | — |  `client/components/workspace/OperationsWorkspace.tsx`, `shared/operations/routes.py` |
| [Telemetry](../client/content/docs/telemetry.md) `/docs/telemetry` | Assess one channel and origin | JSON import |  `shared/operations/analysis.py`, `shared/operations/routes.py` |
| [Safety and compliance](../client/content/docs/compliance.md) `/docs/compliance` | Review a requirement against a version | — |  `client/components/workspace/OperationsWorkspace.tsx`, `shared/operations/routes.py` |
| [Issues and requests](../client/content/docs/issues.md) `/docs/issues` | Create, assign and review an issue | — |  `client/components/workspace/IssueDesk.tsx`, `shared/workspace_services/issues.py` |
| [Notifications](../client/content/docs/notifications.md) `/docs/notifications` | Control inbox and email delivery | — |  `client/app/workspace/notifications`, `shared/workspace_services/notifications.py`, `shared/workspace_services/delivery.py` |
| [Data Intelligence](../client/content/docs/data.md) `/docs/data` | Inspect schema, lineage and quality | — |  `client/components/workspace/DataIntelligence.tsx`, `shared/integrations/metadata.py` |
| [Workflow runs](../client/content/docs/workflows.md) `/docs/workflows` | Approve and resume actions | — |  `client/components/workspace/EnterpriseIntegrations.tsx`, `shared/integrations/routes.py` |

### Architecture

| Page | Task | Example or diagram | Review when changed |
| --- | --- | --- | --- |
| [System overview](../client/content/docs/architecture.md) `/docs/architecture` | Identify runtime boundaries | system |  `gateway/app/main.py`, `run_services.py`, `infra/compose.release.yml` |
| [Gateway and requests](../client/content/docs/gateway.md) `/docs/gateway` | Trace admission and routing | request |  `gateway/app/policy/authority.py`, `gateway/app/router/gateway_router.py`, `gateway/app/proxy/engine.py` |
| [Data architecture](../client/content/docs/storage.md) `/docs/storage` | Identify authoritative stores | — |  `database/migrations`, `shared/knowledge/repository.py`, `shared/knowledge/objects.py` |
| [Jobs and events](../client/content/docs/events.md) `/docs/events` | Understand delivery and retries | jobs |  `shared/knowledge/worker.py`, `database/migrations/012_02_notification_delivery.sql` |
| [Ingestion and indexing](../client/content/docs/ingestion.md) `/docs/ingestion` | Follow bytes to a searchable generation | ingestion |  `shared/knowledge/ingestion.py`, `shared/knowledge/worker.py`, `shared/knowledge/routes.py` |
| [Retrieval and generation](../client/content/docs/retrieval.md) `/docs/retrieval` | Trace ranking and a chat turn | retrieval |  `shared/knowledge/retrieval.py`, `shared/knowledge/chat.py` |
| [Observability](../client/content/docs/observability.md) `/docs/observability` | Interpret probes and failures | — |  `gateway/app/health/runtime.py`, `shared/telemetry.py`, `infra/compose.observability.yml` |

### Services

| Page | Task | Example or diagram | Review when changed |
| --- | --- | --- | --- |
| [Service directory](../client/content/docs/services.md) `/docs/services` | Distinguish deployment units and embedded modules | — |  `run_services.py`, `infra/supervisord.conf`, `docs/task11b/README.md` |
| [Assistant service](../client/content/docs/generation.md) `/docs/generation` | Configure workspace inference | inference |  `services/assistant-service/app/api/v1/knowledge_router.py`, `shared/knowledge/chat.py` |
| [Reasoning service](../client/content/docs/reasoning.md) `/docs/reasoning` | Trace evidence and evaluation | — |  `services/reasoning-service/app/api/v1/reason.py`, `shared/knowledge/routes.py` |
| [Knowledge service](../client/content/docs/knowledge.md) `/docs/knowledge` | Follow a projection to Neo4j | projection |  `services/knowledge-service/app/graph`, `shared/knowledge/graph.py` |
| [Voice service and agent](../client/content/docs/speech.md) `/docs/speech` | Follow an audio turn | voice |  `services/voice-service/app`, `shared/workspace_services/rtc.py`, `shared/workspace_services/voice.py` |
| [Metadata service](../client/content/docs/metadata.md) `/docs/metadata` | Scope native reads | metadata |  `services/data-intelligence-service/app/main.py`, `shared/integrations/metadata.py` |
| [Forms service](../client/content/docs/forms.md) `/docs/forms` | Identify independent forms | — |  `shared/auth/main.py`, `shared/auth/forms_router.py` |
| [Standalone ingestion](../client/content/docs/legacy-ingestion.md) `/docs/legacy-ingestion` | Identify separate uploads | — |  `services/Ingestion-service/app/api/v1/upload.py` |
| [Standalone retrieval](../client/content/docs/legacy-retrieval.md) `/docs/legacy-retrieval` | Distinguish independent indexes | — |  `services/retrievel-service/app/services`, `services/retrievel-service/app/api/v1/search.py` |
| [Standalone maintenance](../client/content/docs/legacy-maintenance.md) `/docs/legacy-maintenance` | Distinguish analysis paths | — |  `services/maintenance-service/app` |
| [Standalone compliance](../client/content/docs/legacy-compliance.md) `/docs/legacy-compliance` | Distinguish scan workflows | — |  `services/compliance-service/app` |

### Integrations

| Page | Task | Example or diagram | Review when changed |
| --- | --- | --- | --- |
| [GitHub and Google Drive](../client/content/docs/connectors.md) `/docs/connectors` | Authorize and synchronize one file | sync |  `shared/integrations/connectors.py`, `shared/integrations/providers.py` |
| [MCP server](../client/content/docs/mcp.md) `/docs/mcp` | Grant tools to an external client | commands + dispatch |  `services/mcp-service/app/main.py`, `shared/integrations/tools.py`, `shared/integrations/routes.py` |
| [OpenMetadata setup](../client/content/docs/openmetadata.md) `/docs/openmetadata` | Connect the catalog | commands |  `docs/task14/operations.md`, `shared/integrations/metadata.py` |
| [Models and embeddings](../client/content/docs/providers.md) `/docs/providers` | Select and verify provider paths | — |  `shared/knowledge/embeddings.py`, `shared/knowledge/local_models.py`, `services/assistant-service/app/api/v1/knowledge_router.py` |
| [Speech providers](../client/content/docs/voice-setup.md) `/docs/voice-setup` | Configure voice dependencies | commands |  `infra/start-voice.ps1`, `services/voice-service/app/config.py` |

### Security and governance

| Page | Task | Example or diagram | Review when changed |
| --- | --- | --- | --- |
| [Organization and access](../client/content/docs/access.md) `/docs/access` | Invite members and manage policy | — |  `client/app/workspace/admin`, `shared/auth/foundation/enterprise.py`, `database/migrations/003_01_foundation.sql` |
| [Authentication](../client/content/docs/identity.md) `/docs/identity` | Understand realm and session boundaries | identity |  `shared/auth/foundation/provider.py`, `gateway/app/policy/authority.py` |
| [Workspace isolation](../client/content/docs/isolation.md) `/docs/isolation` | Understand row policies and data exposure | — |  `database/migrations`, `shared/knowledge/retrieval.py`, `shared/knowledge/chat.py` |

### Developer guide

| Page | Task | Example or diagram | Review when changed |
| --- | --- | --- | --- |
| [Local development](../client/content/docs/development.md) `/docs/development` | Install dependencies and run the site | commands |  `client/package.json`, `.github/workflows/release-quality.yml`, `infra/README.md` |
| [Environment setup](../client/content/docs/configuration.md) `/docs/configuration` | Assign configuration by process | — |  `run_services.py`, `infra/release/gateway.env.example`, `gateway/app/main.py` |
| [Database migrations](../client/content/docs/database.md) `/docs/database` | Initialize and replay a tracked database | commands |  `database/release_migrate.py`, `database/migrations`, `docs/task08/operations.md` |
| [Running services](../client/content/docs/running.md) `/docs/running` | Launch components or the local stack | commands |  `run_services.py`, `docs/task05/verification.md`, `infra/supervisord.conf` |
| [Testing and debugging](../client/content/docs/testing.md) `/docs/testing` | Test and isolate failures | commands |  `.github/workflows/release-quality.yml`, `tests/foundation`, `tests/retrieval` |
| [Staging and deployment](../client/content/docs/deployment.md) `/docs/deployment` | Understand release gates | commands |  `infra/compose.release.yml`, `docs/task12/runbooks.md`, `docs/task14b/README.md` |
| [SDKs and extensions](../client/content/docs/extensions.md) `/docs/extensions` | Identify existing extension points | — |  `services/mcp-service`, `client/lib/api.ts` |

### Troubleshooting

| Page | Task | Example or diagram | Review when changed |
| --- | --- | --- | --- |
| [Common problems](../client/content/docs/troubleshooting.md) `/docs/troubleshooting` | Recover from access, processing and provider errors | — |  `shared/knowledge/worker.py`, `gateway/app/policy/authority.py`, `shared/integrations/providers.py` |

