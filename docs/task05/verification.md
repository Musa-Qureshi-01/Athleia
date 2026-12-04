# Ingestion verification

## Corpus and method

The [reproducible corpus](../../tests/ingestion/corpus/) contains 12 synthetic originals totaling 138,460 bytes. The [generator](../../tests/ingestion/make_corpus.py) uses python-docx, python-pptx, openpyxl, Pillow, ReportLab and a local TrueType font. The checked-in originals fix the input bytes across runs. The cases include a two-page manual with a ruled table, a merged-header workbook with a second sheet, a two-slide handover, a labeled vector P&ID, a raster-only PDF, JPEG and PNG transcriptions, and five ordinary document formats.

[The evaluation](../../tests/foundation/test_ingestion.py) registers, uploads, replays and processes each original with the production routes, restricted worker role, real PostgreSQL RLS and private file backend. Each timed case includes registration, checksum rejection, two content PUTs, a registration replay, cold parser startup, extraction, embedding, database publication and worker return. Cases run sequentially with a warm local Docker image. Concurrency has a separate two-worker correctness test. All evaluation text and diagrams are synthetic.

Extraction recall checks case-insensitive presence of annotated fields. Table scoring checks annotated text at its expected row and column in four grids. OCR uses character edit distance divided by reference length on the lowercased joined lines. Chunk scoring resolves normalized character offsets and source pages against the actual extracted elements. CPU and peak RSS are Linux process measurements reported by the parser. They exclude the Docker daemon, worker, storage and PostgreSQL. The evaluation enables the production parser policy, including isolation and resource counters for TXT.

See [individual measurements](evaluation.json) for every input, parser, page count, preview count and error. The benchmark uses Task 04's local hash embedding model. These figures characterize this machine, corpus and profile.

## Measured results

| Measure | Local result |
| --- | ---: |
| Originals activated | 12/12 |
| Annotated fields present | 48/48 |
| Values in the expected table cells | 36/36 |
| Workbook sheet names and merged header | 2/2 names and 1/1 range |
| OCR character error rate across three scans | 2/153 (1.31%) |
| Chunks resolving to the correct source span and page | 42/42 |
| Largest observed chunk | 252 lexical tokens |
| Median / slowest upload-to-activation | 6.83 s / 7.47 s |
| Total timed processing / sequential throughput | 65.02 s / 11.07 documents per minute |
| Parser CPU per original | 0.48–6.11 s |
| Parser peak resident memory per original | 18.5–353.8 MiB |

The JPEG accounted for both OCR character errors. The raster-only PDF and PNG each matched their 51-character reference. The corpus contains three renderings of the same short transcription. The table score covers four 3×3 annotated regions. The merged header is checked separately against its original workbook range.

## Run locally

Use Python 3.12, gateway dependencies, pytest, PostgreSQL 18 tools on PATH, a dedicated disposable Redis database, the built parser image and a production Console build. The tests bootstrap a separate password-protected PostgreSQL cluster. For the browser run, install Playwright and its supported Edge or Chromium executable. Expose the repository root and gateway on PYTHONPATH, as in the Task 03 guide.

```powershell
docker build -t axios-parser:task05 shared/knowledge/parsers
Push-Location client
npm.cmd run build
Pop-Location
$env:PYTHONPATH = "$PWD;$PWD/gateway"
$env:AXIOS_TEST_REDIS_URL = 'redis://127.0.0.1:56389/15'
$env:AXIOS_INGESTION_EVAL = '1'
$env:AXIOS_EVAL_REPORT = "$PWD/docs/task05/evaluation.json"
$env:AXIOS_KNOWLEDGE_BROWSER = '1'
$env:AXIOS_BROWSER_CAPTURE_DIR = "$PWD/docs/task05/screenshots"
$env:AXIOS_KNOWLEDGE_BENCHMARK = '1'
python -m pytest tests/foundation tests/test_workos_auth.py gateway/tests -q -o asyncio_mode=auto
```

The regression tests exercise immutable replay, unsupported/malformed files, four concurrent ingestions, duplicate originals, changed generations, historical chunk IDs, quota pressure, failed reprocessing, a revoked uploader during embedding, restricted SQL roles, private document/collection grants and cross-tenant access. The restart test disconnects a worker after claim, restarts PostgreSQL, expires the abandoned lease, processes the original through a replacement worker and rejects the old fence. The browser [document preview](screenshots/document-version.png) captures the real production build talking to the authenticated ASGI gateway. The [history capture](screenshots/conversation-library.png) covers the existing assistant workflow with inference unavailable.

## Integrated regression results

The final combined gateway, WorkOS and foundation run passed **71 tests in 144.32 seconds** with all three opt-in suites enabled. This included the production-isolated corpus, authenticated Edge browser flow, and the Task 04 workload with 1,000 documents, 2,000 versions and 10,000 chunks. Pytest reported one Starlette/AnyIO deprecation warning. The standalone pgvector SQL contract also passed on PostgreSQL 18 after applying Task 03, 04 and 05 migrations in a disposable container.

The Next.js production build passed TypeScript and generated 56 pages. It emitted the existing localhost metadataBase warning. ESLint passed on the changed Document Intelligence component. Tests used local storage and a disposable Redis instance.

## Independent service regressions

Each legacy FastAPI service has its own import namespace and was run independently. These suites exercise the older standalone applications. The active ingestion entry point is the Task 03 gateway with the Task 04 knowledge worker.

| Service suite | Passed | Failed |
| --- | ---: | ---: |
| Assistant | 1 | 3 |
| Compliance | 5 | 2 |
| Knowledge | 6 | 2 |
| Maintenance | 3 | 3 |
| Notification | 0 | 2 |
| Retrieval | 7 | 3 |
| Reasoning | 10 | 3 |
| Legacy ingestion | 5 | 7 |
| **Total** | **37** | **25** |

Failures included tests expecting unauthenticated direct API access, older health response shapes, and retrieval ranking and reasoning/document classification expectations. The legacy ingestion tests include direct upload calls rejected at the service boundary. Those failures remain visible in this report.

## Limits of the evidence

- The 12 files establish format coverage on clean synthetic material. Field recall and source-span checks measure transcription and traceability. Semantic retrieval quality, human-preferred chunk boundaries and real plant document accuracy require a labeled field corpus.
- PDF reading order uses geometry. Complex multi-column layouts, borderless tables, rotated labels, densely layered drawings and handwriting can lose structure. Office sources can expose logical positions without physical pagination. Extracted sheets reflect converter output, without spreadsheet recalculation.
- The P&ID case verifies source labels, geometry and a visual preview. Symbol classification, connectivity reconstruction and engineering validation are outside the implemented scope. Unknown figures stay available as evidence for a reviewer.
- The local hash encoder provides deterministic compatibility. The Ollama adapter has a tested model identity, batch and dimension contract using an HTTP fixture. Live Ollama, managed S3, production identities and customer-scale loads were outside this run.
- Parsed artifacts and historical chunk generations consume PostgreSQL storage until document purge. Archive retention, operational capacity and any deployment-specific OCR language/model choice need sizing with representative originals. The local worker requires a Linux container runtime for complex inputs.
