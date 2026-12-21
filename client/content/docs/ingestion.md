# Ingestion and indexing

The gateway stores the original file. A dedicated knowledge worker turns that version into searchable evidence. This split lets the console report upload progress separately from indexing.

## From bytes to passages

```flow
Live library uploads use two HTTP requests. The gateway writes bytes to private storage before completing the upload in PostgreSQL.
client|Document Intelligence|Size and SHA-256 digest
HTTP POST · reserve version, then HTTP PUT · content
service|Gateway|Verify and store bytes
SQL · complete upload
queue|PostgreSQL|Index job
async · claim job and read private object
service|Knowledge worker|Validate or reuse structure
Local process or isolated Docker container · parse
module|Parser|Structured elements
Python · chunk and embed
service|Knowledge worker|Passages and vectors
SQL · publish under lease
store|PostgreSQL|Searchable generation
```

## Process a version

The worker checks the object and looks for reusable structure under the parser profile. Development TXT can use a local decoder. Other formats and production text use the configured parser image with networking disabled. The worker chunks the result, reuses matching vectors by content digest and model, and encodes missing passages in batches.

## Check a scanned document

The PDF parser extracts text and tables and can render scanned pages and mixed drawings for optical character recognition (OCR). Image processing uses RapidOCR. Extracted text can confuse similar characters in equipment identifiers. Compare a passage with the original page or figure before relying on a tag.

## Operate the worker

Set `AXIOS_WORKER_DSN` to a restricted index login. Match storage and [embedding settings](/docs/providers) with the gateway. Build the parser image before processing files. `AXIOS_INDEX_CONCURRENCY` accepts 1 through 8 and defaults to 1.

A stored version can wait indefinitely without a worker. Inspect the job for parser, storage or embedding failures. The worker marks invalid, empty and over-budget documents as terminal failures. Correct the source before replacing it. For transient failures, restore the dependency before using [Retry indexing](/docs/documents). The [standalone ingestion process](/docs/legacy-ingestion) cannot drain this queue.
