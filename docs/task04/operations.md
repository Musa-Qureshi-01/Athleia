# Local operation and API contracts

## Start and verify

1. Use PostgreSQL 18 with Task 03 applied. To use pgvector, install the extension in the database before applying 004_02. Install gateway/requirements.txt in the gateway and indexing environments. Apply all 004 files once, in lexical order, with the migration owner and psql ON_ERROR_STOP=1.
2. Give the gateway a dedicated LOGIN inheriting only axios_runtime. Give the worker a separate LOGIN inheriting only axios_index_worker. The optional monitor LOGIN inherits only axios_knowledge_monitor. Use NOSUPERUSER, NOCREATEDB, NOCREATEROLE and NOBYPASSRLS. Keep schema ownership and migration credentials separate. Set passwords or certificate credentials through the deployment secret store.
3. Configure AXIOS_RUNTIME_DSN, AXIOS_REDIS_URL and both realm configurations using the Task 03 operations guide. Set AXIOS_OBJECT_BACKEND=local, AXIOS_OBJECT_BUCKET=knowledge and AXIOS_PRIVATE_OBJECT_ROOT to an existing, access-controlled absolute directory outside the webroot. Both gateway and worker must see the same durable volume. AXIOS_UPLOAD_LIMIT may lower the eight-MiB ceiling. Enable AXIOS_ENABLE_TEXT_UPLOADS=1 explicitly for the production text profile.
4. For S3 choose AXIOS_OBJECT_BACKEND=s3 and an existing private AXIOS_OBJECT_BUCKET. Use scoped SDK role credentials. Verify conditional puts, GetObject, deletion, version retention and HeadBucket readiness in staging. Never specify cloud secrets in browser configuration.
5. Start the Task 03 gateway and Console. Start the worker with AXIOS_WORKER_DSN and python -m shared.knowledge.worker from the repository root. The local launcher starts and supervises it automatically when that DSN is set. A dedicated runtime supervisor can run additional instances.
6. For local inference set AXIOS_KNOWLEDGE_MODEL_URL to an approved Ollama server origin and AXIOS_KNOWLEDGE_MODEL to its installed model. For an existing hosted provider set AXIOS_KNOWLEDGE_PROVIDER to groq, gemini or openrouter and the approved model name on both gateway and assistant. The assistant needs its provider credential. Both services share the Task 03 assistant service key and a private network. SERVICE_URL_ASSISTANT overrides the assistant's loopback address. Enabling a hosted provider authorizes transmission of the selected history and source excerpts to that provider. Missing inference returns an unavailable response.
7. Supply the operator key to GET /__gateway/knowledge/ready. It checks a restricted DB login, model registry and the private object backend. AXIOS_KNOWLEDGE_MONITOR_DSN enables aggregate queue statistics. Without it the queue field is null. Use the existing gateway health/metrics endpoints for wider service availability. A ready database and volume do not prove a live worker or healthy inference service.

## Gateway contract

All business routes begin with /api/v1. Both verified realms can use them. Tenant selection, workspace selection, session, entitlements and Redis rate scopes follow the security guide. JSON UUIDs identify resources. POST operations use JSON unless noted. The public API never accepts an object key or a SQL role.

| Method and path | Input and response | Authorization, admission and replay |
| --- | --- | --- |
| GET ingest/collections | Up to 200 readable groups with id, name, description and visibility | Documents/workspace.read. Repeatable read. |
| POST ingest/collections | name, optional description/visibility → id, 201 | Documents/documents.upload. Creates a new group per call. |
| PATCH ingest/collections/{id} | Optional name, description, visibility, archived → updated | Creator plus upload permission. Repeat assigned values safely. |
| POST ingest/uploads | filename, size, sha256, request_key, optional document_id, collection_id, title and visibility → version_id, document_id, state, expires_at | Upload permission. New file or owner-managed revision. Scoped key protects replay. |
| PUT ingest/uploads/{id}/content | Raw body → document/version IDs, filename, digest, size and processing_state | Same creator, matching digest and valid registration. Durable index work is unique. |
| POST ingest/documents/upload | Multipart file, optional Idempotency-Key UUID → data-wrapped receipt, 202 | Compatibility upload. Provide the key to safely retry. |
| GET ingest/documents | Optional collection, before (UUID), limit 1–200 → readable documents | Workspace read. UUID-descending cursor. |
| GET ingest/documents/{id} | Metadata, active version and latest 100 revisions with job states | Current document access. |
| PATCH ingest/documents/{id} | Optional title, visibility, lifecycle → updated | Creator plus upload permission. Archive or delete closes discovery. |
| GET ingest/versions/{id}/preview or /download | First 20 chunks or verified binary attachment | Current version/document ACL. Incomplete downloads return 409. |
| GET ingest/documents/{id}/access or ingest/collections/{id}/access | Explicit principal/role grants | Creator management check. |
| PUT ingest/access | Exactly one resource ID and one principal_id/org_role, enabled boolean → updated | Organizational creator plus upload permission. Set/remove operations are idempotent. |
| GET ingest/jobs/{id} | Scoped operation, state, attempts, safe error code, update time | Readable source. |
| POST ingest/jobs/{id}/retry or /cancel | No body → pending or cancelled | Creator plus upload permission. Ineligible transition returns 409. |
| POST retrieve/search | query, search_type, top_k → data.results and elapsed time | Search/query.run. UUID Idempotency-Key and durable quota admission required. |
| GET ingest/entities/{id}/neighbors | Up to 50 evidence-filtered one-hop suggestions | Documents/workspace.read plus readable live source and endpoints. |
| GET assistant/models | Configured inference model descriptors | Assistant entitlement and workspace.read. Configuration can exist while a provider is unavailable. |
| POST assistant/chat | message, optional conversation_id/model → private conversation_id, message_id, answer and versioned citations | Assistant/query.run. UUID Idempotency-Key. Creates the conversation on its first turn. Duplicate reservations return conflict. Failed inference leaves a durable failed turn. |
| GET assistant/conversations or assistant/conversations/{id} | Owner's latest 100 conversations or latest 100 readable messages in order, with citations | Assistant/workspace.read. Membership alone cannot open another user's chat. |
| PATCH assistant/conversations/{id} | No body → archived | Current conversation owner. Removes it from subsequent history. |

Reads use principal and tenant rate scopes. Upload and management writes also use ingestion limits. Search/chat use AI limits and the existing quota admission ledger. The gateway applies public ingress controls to all requests. Task 03 governance records admissions and denied policy checks. Resource procedures record upload registration/completion, document/collection changes, sharing and conversation archiving. Gateway outcome metrics and worker logs cover remaining operations. Keep request IDs and job IDs alongside traces. Do not collect bodies or authorization headers.

Common errors include 400 invalid selection or admission key, 401 inactive session, 403 denied, 404 hidden or missing, 409 conflict/expired, 413 size, 415 unsupported bytes/type, 422 schema/digest, 429 rate/quota and 503 unavailable dependency. A read-only client should discard protected results on errors and re-fetch after mutations. The API provides a bounded technical metadata surface. The Console pages through documents with the same bounded cursor.

## Recovery and observability

Alert on growing pending age, expired running leases, repeated processing errors, failed purges, pool wait time, storage 503s and a rising proportion of 4xx upload outcomes. Gateway metrics include bounded operation/status counters and latency buckets. Worker records job duration and terminal outcome. Aggregate monitor queries expose pending, running, failed, retries and purge backlog. Inspect per-generation status under the source's ACL. Monitor idle workers independently through the process supervisor.

Back up PostgreSQL and the private object store together. Quiesce writers or coordinate a database recovery point with storage versions and manifests. Include checksums and configuration references. Encrypt and restrict backups, maintain separately protected recovery credentials, and retain deletion events for replay after restoration. Restore to a separate database/root first. Verify table counts, active-version links, object integrity, current ACLs, pending jobs and a denied foreign read. Resume workers only after reconciliation. Select retention, RPO and RTO with the deployment owner. The local restore drill covers one quiescent original and a full database dump.

Use the test commands and measurements in the report. Hosted IAM, Supabase publication settings, WorkOS callbacks, backup retention and disaster recovery times require independent staging verification.
