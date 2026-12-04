# Standalone defects and contracts

All 17 reported failures were reproduced by Task 14A in isolated SQLite. Task 14B reran the same suites with Windows loopback enabled. A private service still requires the gateway credential and an Assistant route that accesses tenant-owned data still requires its authenticated principal and tenant headers. Tests inject disposable fixture headers through the real middleware. The Assistant chat test doubles only the inference workflow so it cannot make external calls.

| Service | Failing test | Classification | Resolution |
| --- | --- | --- | --- |
| Assistant | test_list_models | Obsolete test contract | Supply the private gateway credential. |
| Assistant | test_list_tools | Obsolete test contract | Supply gateway credential and scoped identity headers. |
| Assistant | test_sync_chat_completion | Obsolete test contract | Supply scoped headers and inject a deterministic workflow result. The real route and persistence still run. |
| Ingestion | test_classifier_engineering_p_and_id | Implementation defect | Recognize standalone PID filename tokens and piping and instrumentation phrases. Cover an unrelated filename with embedded letters. |
| Ingestion | test_upload_and_retrieve_normalized_document | Obsolete test contract | Supply the private gateway credential and keep normalized entity assertions. |
| Ingestion | test_health_check_returns_200 | Obsolete test contract | Assert the minimal health response produced by the shared boundary. |
| Ingestion | test_valid_pdf_upload_success | Obsolete test contract | Supply the private gateway credential and retain successful admission assertions. |
| Ingestion | test_unsupported_extension_rejected | Obsolete test contract | Authenticate first and assert unsupported extensions remain rejected. |
| Ingestion | test_mime_magic_bytes_spoofing_rejected | Obsolete test contract | Authenticate first and assert MIME signature rejection still runs. |
| Ingestion | test_duplicate_upload_rejected | Obsolete test contract | Authenticate first and retain duplicate detection assertions. |
| Knowledge | test_health_endpoint | Obsolete test contract | Assert the minimal shared health response. |
| Knowledge | test_api_import_and_search | Obsolete test contract | Authenticate the private client and retain package import and search assertions. |
| Retrieval | test_retrieval_health_check_returns_200 | Obsolete test contract | Assert the minimal health response. |
| Retrieval | test_hybrid_retriever_dense_sparse_and_rrf_fusion | Implementation defect | Use BM25L in the standalone sparse path to retain matches whose Okapi IDF is zero in a two-document corpus. Preserve an empty result for unmatched tokens. |
| Retrieval | test_index_and_search_end_to_end_api | Obsolete test contract | Authenticate the private client and retain index/search/purge assertions. |
| Notification | test_health_check | Obsolete test contract | Assert the minimal shared health response. |
| Notification | test_create_and_list_notifications | Obsolete test contract | Authenticate the private client and retain create/list/read/purge coverage. |

Reviewing the standalone retrieval lifecycle also found index replacement and purge selected rows by document ID alone. Both operations now include the caller's tenant. The end-to-end test indexes the same document ID in two fixture tenants and verifies that replacement and purge preserve the other tenant's result. The canonical PostgreSQL hybrid pipeline uses its existing separate implementation.

All 36 standalone tests passed after these changes. The separate Gateway suite passed all 39 tests. None of the original 17 failures were classified as missing dependencies. An initial Windows sandbox run in Task 14A could not create an asyncio loopback socket. The same tests ran with loopback in both the original failure capture and the Task 14B pass.

## Resumed foundation verification

The corrected standard suite ran without the experimental outage fixture that shared schema and index state with other tests. It returned **64 passed, one failed, two setup errors and six default opt-in skips**. The failure was the Redis-dependent sessions and limits test. The setup errors were the Neo4j projection and bounded-lookup tests, which timed out against the disposable service. The separately exercised outage scenario reached the expected 503 for metadata, served an authorized search result and grounded answer, and returned Voice readiness. Its experimental fixture was removed after it conflicted with the shared integration migration fixture. The regular suite needs a rerun with reachable Redis and Neo4j before all 133 previously passing cases can be reconfirmed.

The final browser suite, database workload, knowledge workload, retrieval evaluation and live synthetic Gemini evaluation passed on rerun. The parser corpus needs the local Docker runtime. The stateless MCP smoke test passed independently on SDK 1.30.0, including tool discovery, authorized invocation and rejection of ungranted requests. [Regression results](regression-evidence.json)

## Post-reboot results

All three previously interrupted cases passed together in 101.91 seconds on isolated Redis and Neo4j. Combined with the earlier 64 passing foundation cases, this gives passing evidence for all 67 across the two runs. The parser opt-in passed in 91.36 seconds. It indexed all 12 documents, recovered 48 of 48 expected fields and recorded 42 correct citation spans. All six opt-in checks now have passing runs. [Per-document parser results](parser-recovery.json)

Native OpenMetadata 2.0.10 completed both source ingestions and the PostgreSQL quality workflow with zero logged errors and 100% workflow success. The quality runner executed both the expected-row-count check and the deliberately failing example on the fixture table. API credential masking remained enabled. The quality account had SELECT access and no INSERT privilege on the table.

A subsequent authenticated read of the catalog confirmed both verdicts from this run. At 06:47:37 UTC, `fixture_expected_rows` recorded Success. At 06:47:38 UTC, `fixture_failure_example` recorded Failed, as expected for its deliberately incorrect row count. [Persisted quality verdicts](native-quality-results.json)
