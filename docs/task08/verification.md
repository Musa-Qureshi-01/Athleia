# Task 08 verification

## Corpus and measurement

Five short engineering records have hand-labelled, directed triples. They cover transfer, controls, instrumentation, isolation and a tentative engineering statement. The same originals ran through the pre-cutover PostgreSQL function and the Graphify projection. The evaluation also ingested a measurement spreadsheet and an engineering schematic through Task 05. Those two files exercise table readings, units and figure provenance and are outside the five-triple precision denominator. [Executable corpus and assertions](../../tests/foundation/test_graph_intelligence.py) · [Raw run](benchmark.json)

| Measurement | Result |
| --- | --- |
| Identifier precision and recall | The projection recovered all ten expected equipment labels, with zero additional equipment labels. |
| Relationship precision | All five directed, typed assertions matched the labels, including the tentative assertion when unverified candidates were requested. The historical builder produced five correct unordered co-mentions and zero matching directed engineering predicates. |
| Reviewed alias retrieval | For one query with two relevant documents, hybrid returned one of two at rank eight. Graph-assisted hybrid returned both. A grant restricted to one document did not expose the second. |
| Model cost | The deterministic run made zero model calls and consumed zero model tokens. CPU, storage, I/O and database operation still incurred local compute cost. |
| Warm authorized traversal | P50 269.3 ms and P95 398.9 ms over 21 requests. |
| Matched full pipelines | For five documents the legacy path took 1.32 s and the Graphify/Neo4j path took 1.84 s. Both include upload, validation, the fixture's duplicate and bad-content requests, and ingestion through queryable graph publication. |
| Existing-document backfill | Graphify extraction, projection and acknowledgement for the five already indexed originals took 0.55 s. |

The matched benchmark uploaded identical bytes and titles in two fresh organizational scopes. The legacy arm ran first. PostgreSQL, the parser and object storage were local. The dedicated graph-only rerun passed three tests in 56.06 seconds and generated the raw report. These are single batch wall times with warm dependencies.

The traversal sample covers the in-process public gateway, restricted PostgreSQL evidence selection, loopback HTTP to the private Knowledge Service, Bolt reads, community detection and final evidence revalidation. P95 is the twentieth sorted sample out of 21. This corpus tests supported English predicates and one reviewed alias. Broader terminology, ambiguous equipment at multiple plants, real-model quality, multi-user P95 and production operating costs require separate measurements.

## Regression coverage

The combined foundation, WorkOS and gateway follow-up passed all **84 tests in 442.74 seconds**, including three launcher regressions. The authenticated browser check also rendered the connector catalog and inspected its vendor marks. All opt-in database, ingestion, retrieval, browser and real graph restart checks were enabled. Three dependency deprecation warnings were reported.

- The graph integration exercised an existing-data backfill, a refused premature cutover, a successful cutover, scoped entity resolution, inferred edge review and rejection, tenant boundaries, personal versus organizational access and grant revocation. A fault after the Neo4j commit exercised replay before PostgreSQL acknowledgement. A simulated write failure exercised retries. Deletion and a subsequent stale write exercised tombstone ordering.
- The database restart test restarted only the dedicated test Neo4j container and compared exact assertion IDs after service recovery. The local persistent development instance is Neo4j 5.26.34. Three named uniqueness constraints and the scoped evidence index initialize through the Knowledge Service.
- A separate two-predicate regression exercises an explicit and a tentative relationship between the same endpoints. A loopback HTTP test exercised Graphify's actual Ollama transport, with a controlled model response. Live generative-model accuracy and cost remain unmeasured.
- The normal Knowledge Service ASGI entry point started with its package repository, rejected an unauthenticated private call and returned a successful authenticated Bolt read. A cold first read returned 503 before the bounded retry succeeded. Use an actual read to check query readiness after startup.
- An authenticated Edge session uploaded and indexed an inspection log, opened the Knowledge Explorer with the documents entitlement, selected P-101, followed its connections and inspected the cited revision. [Captured Explorer](explorer.png)
- The console production build compiled and type-checked all 56 pages. Scoped ESLint passed. The separate PostgreSQL 18 pgvector contract passed.
- Additional launcher tests verify that only the Knowledge Service inherits graph credentials, that importing the auth settings cannot export them from dotenv, and that the Windows launcher delegates to the same supervisor.
- The eight independently run service suites produced 38 passes and 25 failures. The per-suite pass/fail counts match the recorded Task 06A baseline. They include private-route credential and health-response expectations and legacy classifier, ranking and reasoning assertions. [Previous baseline](../database/verification.md)

| Independent suite | Passed | Failed |
| --- | ---: | ---: |
| Assistant | 1 | 3 |
| Compliance | 5 | 2 |
| Knowledge packages | 6 | 2 |
| Maintenance | 3 | 3 |
| Notifications | 0 | 2 |
| Legacy retrieval | 7 | 3 |
| Reasoning | 11 | 3 |
| Legacy ingestion | 5 | 7 |

## Reproduce

Use the existing [foundation test environment](../database/verification.md), install the Knowledge Service requirements, and start an isolated Neo4j Compose project with a separate volume and loopback port. Supply its URI and password via AXIOS_GRAPH_TEST_URI and AXIOS_GRAPH_TEST_PASSWORD. Set AXIOS_GRAPH_TEST_CONTAINER to its container name beginning with axios-task08-test- to exercise the real restart. AXIOS_GRAPH_REPORT selects the output JSON path. AXIOS_GRAPH_CAPTURE enables the optional Knowledge Explorer browser capture after building the console. Use disposable PostgreSQL, Redis and graph instances for this run.

```sh
python -m pytest tests/foundation/test_graph_intelligence.py -q
python -m pytest tests/foundation tests/test_workos_auth.py gateway/tests -q -o asyncio_mode=auto
```

The combined run additionally enables AXIOS_RETRIEVAL_EVAL, AXIOS_INGESTION_EVAL, AXIOS_KNOWLEDGE_BROWSER, AXIOS_KNOWLEDGE_BENCHMARK and AXIOS_DB_BENCHMARK. Set AXIOS_BROWSER_CAPTURE_DIR and AXIOS_SEARCH_CAPTURE to a temporary output directory and file to retain the earlier tasks' published captures.
