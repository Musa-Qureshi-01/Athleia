# Retrieval evaluation and regression results

## Ranking comparison

Four profiles searched the same 14 documents and 29 passages through the authenticated gateway test client. Task 05 ingested the originals and activated their vectors. The 21 queries cover identifiers, engineering vocabulary, misspellings, factual questions, ambiguous terms, comparisons across documents and missing evidence. Nineteen have passage judgments and two have no relevant source. The [corpus and judgments](../../tests/retrieval/judgments.json) and [per-request ranks and timings](measurements.json) are included.

| Profile | Recall@5 | Precision@5 | MRR | nDCG@5 | Context relevance | P50 ms | P95 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Keyword | 0.9211 | 0.3053 | 0.9474 | 0.9121 | 0.4246 | 78.05 | 114.60 |
| Dense MiniLM | 0.9474 | 0.3158 | 1.0000 | 0.9831 | 0.4947 | 119.56 | 194.22 |
| Hybrid RRF | 1.0000 | 0.3368 | 1.0000 | 0.9824 | 0.4158 | 137.22 | 236.39 |
| Hybrid with MiniLM cross-encoder | 1.0000 | 0.3368 | 1.0000 | 0.9795 | 0.4202 | 161.56 | 308.17 |

Hybrid RRF returned every judged relevant passage in the first five and placed a relevant passage first for every answerable query. The cross-encoder retained that recall, lowered nDCG by 0.0029 and added 71.78 ms at P95. Hybrid RRF is the default. Dense-only ranked highest for context relevance in this corpus and missed some judged passages. All four profiles returned no passages for both unanswerable queries.

Quality metrics are macro-averages over the 19 answerable queries from the first pass. Recall divides the number of relevant hits by the number judged relevant. Precision divides relevant hits by five, including when fewer hits are returned. MRR uses the rank of the first relevant passage. nDCG uses graded judgments and logarithmic rank discounting. Context relevance measures the fraction of distinct anchor and expanded passage IDs that carry a positive judgment. It measures selection precision and does not establish that an adjacent passage is useless to a human reader.

For latency, the experiment warmed the models and query-vector cache, rotated profile order and ran three repetitions per query, producing 63 measured requests per profile. Timing includes the in-process HTTP request, gateway and SQL work, and configured inference. Results reflect local CPU execution, warm queries and a small synthetic English corpus with author-assigned judgments. Production network overhead, cold loading, large single-workspace latency, multilingual quality and customer relevance require separate measurement. The dense query computes cosine distance over eligible vectors in PostgreSQL. Cost scales with the authorized candidate population.

## Regression results

The combined foundation, WorkOS auth and gateway suites passed **74 tests in 115.08 seconds** with all four opt-in evaluations enabled. The run used PostgreSQL 18, disposable Redis, a real parser container and the production console build. The inherited Task 04 workload exercised 1,000 documents, 2,000 versions and 10,000 chunks. Its synthetic workload is separate from the judged ranking comparison. The standalone PostgreSQL 18 pgvector SQL contract also passed.

- Tenant, workspace, personal-account and document-grant tests checked search before and after a grant change, including with a warm vector cache. The suite checked four overlapping search clients, deleted documents, superseded versions, reprocessed generations and contextual evidence lineage.
- Saturation returned 429 with Retry-After. Encoder failure retained keyword discovery in hybrid mode. Dense-only returned 503. Cross-encoder failure retained fused ranks. The gateway rejected caller-supplied evidence and prevented dispatch after revocation.
- The private Reasoning Service independently accepted service-authenticated evidence, preserved source lineage and rejected a direct unauthenticated request. The gateway handoff test used an HTTP transport fixture. Hosted answer generation and production identity services were outside the test environment.
- The authenticated browser exercised Universal Search, a filtered preview and the explicit Ask Axios draft transition. The Next.js production build completed TypeScript checks and generated 56 pages. ESLint passed for the search page and Universal Search component. The build reported the existing metadataBase warning and the combined tests reported one Starlette/AnyIO deprecation warning. [Browser capture](search-workspace.png)

| Independent service suite | Passed | Failed |
| --- | ---: | ---: |
| Assistant | 1 | 3 |
| Compliance | 5 | 2 |
| Knowledge | 6 | 2 |
| Maintenance | 3 | 3 |
| Notifications | 0 | 2 |
| Legacy retrieval | 7 | 3 |
| Reasoning, including the new private handoff test | 11 | 3 |
| Legacy ingestion | 5 | 7 |
| **Total** | **38** | **25** |

The failure counts match the [Task 05 service baseline](../task05/verification.md). Failures include direct API tests expecting access without the required service credential, older health-response shapes, a legacy retriever returning no results and industrial classification assertions. The original service suites remain red. The Windows runtime blocked a legacy SQLAlchemy binary, so the ingestion, retrieval, reasoning and notification suites were run separately in offline Linux containers with read-only source mounts.

## Reproducing the experiment

Use Python 3.12, the repository's gateway and test dependencies, PostgreSQL 18 tools on PATH and an AVX2-capable CPU. Run these commands from the repository root in the activated environment. The download script verifies each model and tokenizer against a pinned digest. Use a dedicated disposable Redis database for the full regression run.

```powershell
python -m pip install -r docs/task06/models-requirements.txt
python tests/retrieval/fetch_models.py
$env:PYTHONPATH = "$PWD;$PWD/gateway"
$env:AXIOS_RETRIEVAL_EVAL = '1'
$env:AXIOS_RETRIEVAL_REPORT = "$PWD/docs/task06/measurements.json"
python -m pytest tests/foundation/test_enterprise_retrieval.py -q -o asyncio_mode=auto
```

For the combined run, first build the parser image, build the client and install the browser as described in the [Task 05 verification instructions](../task05/verification.md). Set AXIOS_TEST_REDIS_URL to the test database. Keep the retrieval evaluation variables above, then run the following commands.

```powershell
$env:AXIOS_INGESTION_EVAL = '1'
$env:AXIOS_KNOWLEDGE_BENCHMARK = '1'
$env:AXIOS_KNOWLEDGE_BROWSER = '1'
$env:AXIOS_BROWSER_CAPTURE_DIR = "$PWD/tmp/task06"
$env:AXIOS_SEARCH_CAPTURE = "$PWD/docs/task06/search-workspace.png"
python -m pytest tests/foundation tests/test_workos_auth.py gateway/tests -q -o asyncio_mode=auto
```
