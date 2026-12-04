# Migration verification and measured workloads

## Matched database workload

PostgreSQL 18.6 ran the before/after experiment on the same populated database, with eight tenants, 8,000 revisions, 8,000 chunks, 8,000 structured artifacts, 8,000 conversations and 8,000 jobs. Of the jobs, 256 were pending. The runner analyzed the tables, warmed each query five times and measured 41 executions per phase. Timings are client wall time on the local database connection. Shared buffer hits come from a separate EXPLAIN (ANALYZE, BUFFERS) execution. Preview, history and live-evidence queries used the restricted runtime role with a selected principal and workspace. Admission used the same privileged count and filter as the queue trigger. [Raw plans and measurements](benchmark.json) · [Workload fixture](../../tests/foundation/test_database_workload.py)

| Query | Before P50 ms | After P50 ms | Before P95 ms | After P95 ms | Shared buffer hits before → after |
| --- | ---: | ---: | ---: | ---: | ---: |
| Preview one source structure | 0.977 | 0.382 | 1.057 | 0.488 | 332 → 15 |
| Latest 100 private conversations | 253.301 | 0.928 | 260.500 | 1.148 | 12,732 → 149 |
| Count pending/running index jobs for one tenant | 0.188 | 0.169 | 0.258 | 0.257 | 6 → 6 |
| Read current evidence for the selected workspace | 1.040 | 1.021 | 1.132 | 1.406 | 311 → 311 |

The preview plan moved from a sequential scan discarding 7,999 rows to an index lookup. The private-history plan evaluated the selected workspace permission once per statement and used the partial index for 900 open conversations. Both versions sorted and returned 100 rows. The queue count visited 32 index entries for the selected tenant instead of 256 global pending entries. Its P95 was effectively unchanged on this fixture. The live view retained the same buffer count and increased measured P95 by 0.274 ms. It centralizes the active-evidence permission contract.

These measurements cover warm, single-client SQL reads on synthetic data. They do not establish a production SLA, cold-storage performance, sustained write throughput, WAL recovery time or a threshold for selecting a different database. The separate foundation workload also ran the existing 1,000-document, 2,000-version, 10,000-chunk test and its concurrent revision admissions. Task 06 retrieval quality and latency use a different corpus and measurement boundary. [Retrieval benchmark](../task06/verification.md)

## Installation and regression results

The combined foundation, WorkOS and gateway run completed **78 tests in 130.41 seconds** with one Starlette/AnyIO deprecation warning. All opt-in browser, ingestion, retrieval and database workloads were enabled. The standalone SQL contract also passed on a disposable PostgreSQL 18 server with pgvector installed before the migrations.

| Check | Recorded outcome |
| --- | --- |
| Clean and legacy installation | All twelve forward migrations applied to an empty database and to one bootstrapped with the legacy public schema and representative records. Introspection showed 40 governed base tables, two views and 32 policies. |
| Populated upgrade | The upgrade refused an intentionally mismatched historical artifact FK and rolled the migration back. After correction of that fixture's evidence, the migration accepted both generations and exposed only the active one. Inconsistent running leases and edits to an original digest were rejected. |
| Downgrade and roll-forward | A reviewed asset, its UUID and evidence binding survived the down scripts in the protected saved schema. The runtime lost schema access. Reapplying the forward scripts returned the original ID. |
| Backup and restore | A custom-format pg_dump was restored with pg_restore --exit-on-error into another database. Assertions checked the principal, preserved legacy user, version UUID, active generation, original digest, both chunk IDs and reviewed asset reference. |
| Scope and revocation | Organizational and personal users with the same site/key received different assets. Other tenants and ungranted members could neither enumerate the mention nor assign it. A grant allowed a member to read the assignment; revocation hid it from both the API and direct RLS reads. A cross-scope asset FK failed even for the fixture administrator. |
| Concurrency and lifecycle | Four simultaneous review requests for two mentions converged on one UUID. A conflicting reassignment returned 409. Reprocessing hid the old occurrence, a new review reused the asset, and source deletion removed the last visible binding. Worker login had no access to the registry schema. |
| Private history | Only the conversation owner in the selected workspace could list the row. A same-tenant member, foreign tenant, personal account, invalid workspace selection and subsequent archive all returned no row. |
| Existing operations | The combined run covered durable worker recovery, atomic generation activation, B2B and B2C isolation, retrieval scoring and evidence revocation, gateway policies, uploads, the authenticated console and Ask Axios. |

The eight independent service suites produced **38 passes and 25 failures**, matching the [Task 06 baseline](../task06/verification.md). Assistant recorded 1/3 passed/failed, compliance 5/2, knowledge 6/2, maintenance 3/3, notifications 0/2, legacy retrieval 7/3, reasoning 11/3 and legacy ingestion 5/7. The failures include direct requests rejected by the private service boundary, old health-response expectations, and legacy ranking/classification assertions. The four SQLite-based ingestion, retrieval, reasoning and notification suites ran in isolated Linux containers. The remaining four ran with Python 3.12 and temporary local databases.

## Reproduction

Use the existing Python 3.12 test environment, PostgreSQL 18 command-line tools on PATH and the gateway on PYTHONPATH. The cluster fixture creates new local databases with random credentials. Activate the existing parser container, model files, disposable Redis and production browser build as described in the [Task 06 verification guide](../task06/verification.md). Run from the repository root.

```powershell
$env:PYTHONPATH = "$PWD;$PWD/gateway"
$env:AXIOS_DB_BENCHMARK = '1'
$env:AXIOS_DB_BENCHMARK_REPORT = "$PWD/docs/database/benchmark.json"
python -m pytest tests/foundation/test_database_architecture.py tests/foundation/test_database_workload.py -q
```

For the combined run also set AXIOS_RETRIEVAL_EVAL, AXIOS_INGESTION_EVAL, AXIOS_KNOWLEDGE_BROWSER and AXIOS_KNOWLEDGE_BENCHMARK to 1, configure AXIOS_TEST_REDIS_URL for a disposable Redis database, and run `python -m pytest tests/foundation tests/test_workos_auth.py gateway/tests -q -o asyncio_mode=auto`. For the pgvector contract, create the vector extension in a disposable database first, apply all forward migrations, then execute tests/foundation/pgvector_contract.sql with psql ON_ERROR_STOP enabled.
