# Task 04 implementation and verification

The gateway now serves both Task 03 realms from the same PostgreSQL knowledge schema. Each request resolves a tenant, workspace and actor. Documents have ACLs, immutable original bytes, independently indexed revisions and a durable job queue. The Console reads live library records, version history, evidence and private chats through authenticated gateway routes. Source revocation also restricts earlier source-derived answers.

## Local verification

| Check | Outcome |
| --- | --- |
| Automated suites | 63 regression and integration tests passed in 20.88 s. The default run skipped the two opt-in checks. The benchmark and the browser test each passed in a separate run. The suite emitted a Starlette TestClient dependency deprecation warning. |
| Browser | Headless Edge created a private collection, uploaded a file, reloaded the library and opened its indexed preview. It also submitted a question with inference unconfigured, reloaded and reopened the saved conversation showing the failed generation. Two screenshots are linked below. |
| Migrations | All four Task 03 files and five Task 04 files applied to an empty local PostgreSQL database and to one initialized with the legacy public schema and representative Task 03 records. |
| Restricted roles | Runtime and worker LOGINs exercised the production SQL. Direct worker SELECT on chunks was denied. Guessed resource IDs, foreign tenants, personal accounts and a second workspace were tested. |
| Original files | Local private volume exercised UTF-8 upload, hash mismatch, path/type checks, immutable replay, authorized original download and purge. |
| Versions, graph and search | Indexed revision changes, exact equipment identifier search, all three retrieval modes, collection ceilings, grant revocation, graph endpoint FKs and hidden neighbors were exercised. |
| Conversation provenance | A deterministic inference fixture isolated persistence from model quality. History resolved the original version after replacement. Revoking a source hid the prior answer. Deletion redacted it. Private history was denied to a different principal. |
| Restart | PostgreSQL restarted after a restricted worker claimed a committed job. The test advanced the expired lease, reclaimed it through a new connection and verified that the original token could neither publish twice nor restore a deleted document. |
| Backup and restore | A real pg_dump/pg_restore round-trip into a separate database, paired with a copied original, restored the expected bytes to the owner and denied another tenant. |
| pgvector | Separate PostgreSQL 18 container with pgvector 0.8.7. A restricted worker published a 384-value vector. The owner retrieved it, the other personal account saw no candidate, and the cosine contracts handled identical, orthogonal and zero vectors. |
| Console build | Next.js production build and TypeScript passed. The existing metadataBase warning uses localhost for social-image URLs during build. |

## Workload

The opt-in workload creates 10 organizations and 100 personal tenants in total, 1,000 logical documents, 2,000 immutable revision rows and 10,000 chunks. Each document has nine current chunks and one historical chunk. Organizational documents receive representative role grants. The test queries one authorized organization, distributed across roughly nine to ten documents per tenant. It uses synthetic rows, the native PostgreSQL cosine implementation, a warm process and a local connection. It excludes provider inference, network ingress, blob I/O and document extraction.

| Operation | Samples | Median | Slowest |
| --- | ---: | ---: | ---: |
| Authorized document listing | 9 | 4.31 ms | 14.57 ms |
| Sparse search | 9 | 6.56 ms | 9.39 ms |
| Dense exact search | 9 | 12.75 ms | 14.27 ms |
| Hybrid search | 9 | 13.12 ms | 13.52 ms |
| Single document permission predicate | 9 | 0.36 ms | 0.63 ms |
| Register revision and enqueue, including scoped transaction | 9 | 6.33 ms | 12.45 ms |

Thirty-two concurrent same-document revision registrations and job enqueues completed in 162.62 ms with eight clients. The pool opened five connections against its twelve-connection maximum. It recorded 56 checkout requests, 32 queued checkouts, 797 ms of aggregate wait and zero outstanding waiters at the final snapshot. A primary-key document probe used one index search, 20 shared-buffer hits and 0.247 ms execution time including its scoped filter. These measurements describe this fixture and machine.

Before changing the RLS predicates, an earlier run measured median hybrid latency of 431.51 ms. The final chunk and version policies use sets of authorized parents, with RLS still enforced on each parent relation. Database and machine load varied between runs. Large single-tenant libraries, broad grants, cold cache, skew, S3 latency and multi-worker saturation need separate measurements.

## Reproduce

Use a scratch PostgreSQL installation on PATH, Python 3.12 with gateway dependencies, repository root and gateway on PYTHONPATH, and a dedicated Redis test database in AXIOS_TEST_REDIS_URL. The test fixture creates two temporary, password-protected PostgreSQL databases and stops its cluster after the run. Run from the repository root.

~~~text
python -m pytest tests/foundation tests/test_workos_auth.py gateway/tests -q -o asyncio_mode=auto
~~~

Set AXIOS_KNOWLEDGE_BENCHMARK=1 and run tests/foundation/test_knowledge_workload.py with pytest -s for timings and EXPLAIN ANALYZE BUFFERS. For the optional browser check first build client with npm run build, install the Python Playwright package and Edge, then set AXIOS_KNOWLEDGE_BROWSER=1 and run tests/foundation/test_knowledge_browser.py. The browser bridge forwards API requests to the production ASGI gateway. A test RSA issuer signs the disposable identity. PostgreSQL, private files, Redis and the worker execute locally. No browser success depends on a hosted WorkOS account. For pgvector use a newly migrated disposable database with the extension installed before 004_02, then run tests/foundation/pgvector_contract.sql with ON_ERROR_STOP=1.

## Modified file inventory

| Area | Files |
| --- | --- |
| Schema | database/migrations/004_01_resources.sql, 004_02_lifecycle.sql, 004_03_processing.sql, 004_04_contracts.sql, 004_05_provenance.sql |
| Gateway and startup | gateway/app/main.py, gateway/app/policy/authority.py, gateway/app/metrics/collector.py, gateway/requirements.txt, shared/auth/foundation/store.py, run_services.py |
| Persistence, storage and jobs | shared/knowledge/routes.py, repository.py, objects.py, indexing.py, worker.py, chat.py |
| Private inference | services/assistant-service/app/main.py, api/v1/knowledge_router.py and llm/providers/gemini.py, groq.py, openrouter.py |
| Console | client/components/workspace/LiveLibrary.tsx, client/app/workspace/documents/page.tsx, assistant/page.tsx, intelligence/page.tsx, client/lib/api.ts, corpus-store.ts |
| Verification | tests/foundation/conftest.py, test_knowledge.py, test_knowledge_flow.py, test_knowledge_browser.py, test_knowledge_workload.py, pgvector_contract.sql |
| Documentation | The ten Task 04 documents in this directory and the two browser captures below |

## Release boundaries and follow-on tasks

The S3 adapter, provider adapters and hosted identity configuration require real deployment credentials for staging verification. No hosted Supabase migration, WorkOS callback, provider call or S3 access was performed. No reviewed legacy customer records or corresponding originals were available in the local service databases. Populated deployments must reconcile those before cutover. Version retention, cold restores, per-tenant storage quotas, scanner integration and monitoring thresholds require deployment decisions.

Task 05 owns multi-format parsing, richer page/geometry and artifact production, scanner integration and extraction profiles. Task 06 can introduce model-specific generation storage, measured ANN, relevance evaluation and reranking against the authorized exact baseline. Task 07 can improve source selection, claim-level citation verification, inference evaluation and answer retention. Current machine-extracted co-mentions are suggestions; human confirmation and operational ontology belong to later industrial workflows.

[Document version and private preview](screenshots/document-version.png) · [Private conversation library](screenshots/conversation-library.png) · [API and local setup](operations.md) · [Migration and rollback](migration.md)
