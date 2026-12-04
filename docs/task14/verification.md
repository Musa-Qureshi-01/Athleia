# Verification

Verification used real OpenMetadata 2.0.10 and synthetic source assets on the local Axios Docker Compose project.

| Check | Observed result |
| --- | --- |
| PostgreSQL connector | Official metadata CLI finished successfully and the sink processed seven records. Axios found the pump table and returned its three columns through the live catalog. |
| ClickHouse connector | Official metadata CLI finished successfully and the sink processed six records. Axios found the pressure-reading table. |
| Background ingestion | The optional sync worker completed one scheduled PostgreSQL ingestion cycle using the pinned native CLI. |
| Lineage | The catalog returned two authorized nodes, a reviewed view edge and its column mapping. The relation was supplied from the fixture's actual SQL view definition through the OpenMetadata API. |
| Data quality | The profiler job completed. The native `metadata test` attempt could not use the masked saved connector credentials. A read-only PostgreSQL count verified three rows. The test harness published the measured profile and two assertions through the OpenMetadata API and official SDK. Axios read a passing and a failing result from the real catalog. |
| Access | Verified disabled default, B2C denial, cross-tenant denial, per-principal credential unlink, and entitlement revocation in the Console API and MCP dispatch. The adapter test excludes a resource whose indexed candidate fails a fresh source read. |
| Assistant | An explicit metadata answer returned a working Axios resource citation. |
| Dependency outage | With the private adapter stopped, catalog returned 503 and ordinary authenticated knowledge search still returned the authorized document with HTTP 200. Catalog returned HTTP 200 after the adapter restarted. |
| Native MCP and source access | OpenMetadata accepted MCP initialization and listed 15 native tools. Axios exposed only the governed metadata read tools through its own grants. Logging the test user out of OpenMetadata invalidated the source token (source 401, Axios adapter 403). |
| Persistent catalog and glossary | A full OpenMetadata dependency restart preserved the pump catalog record and the fixture glossary term. Both native searches returned HTTP 200 and one match. |
| Regression | **66 passed, five opt-in skipped** across foundation, gateway, WorkOS, ingestion, retrieval and graph. Console TypeScript checking passed. |

The native quality runner was not verified with a managed secrets configuration. Browser visual checks using a real WorkOS account and production source authorization mappings remain open. Metadata records stay live in OpenMetadata. No public deployment was performed.

## Runtime footprint

A Docker point sample with the optional stack idle after the live checks measured about **2.07 GiB** across the adapter, OpenMetadata server, Elasticsearch and metadata PostgreSQL. The adapter accounted for **39.25 MiB**. The sum of the four Docker CPU readings was **8.33%** of one core at sampling time. Persistent PostgreSQL and search directories totaled **110.07 MiB**, excluding container images and ingestion logs. This fixture snapshot does not estimate connector peak memory or production storage growth.

Ten end-to-end catalog requests had a **157.9 ms median** and **247.1 ms maximum**. Single-request observations were **129.6 ms** for schema inspection, **102.7 ms** for lineage, and **134.7 ms** for quality. Those individual measurements are not tail-latency estimates.

## Matched 40 RPS comparison

The Task 13A.1 harness restored the same 200 signed identities, 120 indexed documents, empty Redis rate windows, and two gateway replicas per arm. Each gateway had two CPU cores, 2 GiB and a 12-connection pool. Every arm used the same 30-second, 40 RPS schedule with a deterministic model. The enabled cases ran all four optional catalog containers and granted the entitlement to one fixture organization. The disabled cases stopped those containers and removed that entitlement. The workload exercised ordinary Axios operations, with the expected graph dependency response and Voice readiness. Metadata operation timings were measured separately.

| Arm | Completed RPS including drain | P95 / P99 | Drops | Unexpected failures | Gate |
| --- | ---: | ---: | ---: | ---: | --- |
| Enabled | 39.86 | 973 / 1,623 ms | 0 | 0 | Per-endpoint latency missed |
| Disabled | 39.28 | 1,256 / 1,985 ms | 5 | 0 | Drops and per-endpoint latency missed |
| Disabled, repeat | 39.91 | 547 / 891 ms | 0 | 0 | Passed |
| Enabled, repeat | 39.20 | 737 / 1,101 ms | 0 | 0 | Issue list and notification P95 missed |
| Archived Task 13A.1 image, optional stack stopped | 39.72 | 916 / 1,534 ms | 0 | 0 | Per-endpoint latency missed |

Both enabled runs met the zero-drop and unexpected-failure gates. Neither cleared all endpoint latency budgets. The disabled repeat returned close to the Task 13A.1 final P95 of 527 ms. The first disabled run and the contemporaneous archived image also missed targets, so this sample cannot attribute latency variation to a specific component. Full baseline preservation with OpenMetadata co-located on this host remains unverified. [Machine-readable results](evidence.json)

The disposable verification containers were removed at the end. Docker confirmed that the existing five developer services were still running under `axios`. The dedicated OpenMetadata volumes were retained.
