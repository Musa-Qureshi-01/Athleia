# Enterprise search

Axios searches the active generations published by Task 05. The gateway runs ranking against PostgreSQL through the Task 03 runtime login. The same repository serves Enterprise Search, Universal Search suggestions and Ask Axios. See the [evaluation and verification report](verification.md) for the measured ranking comparison.

## Ranking and evidence

| Stage | Implementation |
| --- | --- |
| Query understanding | Normalize spacing and common equipment-tag variants such as PT202. Extract tags and meaningful words. Expand selected engineering abbreviations and conservatively correct near matches against an industrial vocabulary while retaining original terms. Classify identifier, discovery, comparison, keyword and question intents. |
| Planning | All modes have a primary query. Comparison searches may add up to two tag or clause branches. Exact search uses a single branch. Planning uses local rules and requires no LLM call. |
| Authorization scoping | Select the tenant and workspace from the verified session. Each candidate query joins visible documents to chunks on tenant, workspace, active version and active generation. PostgreSQL RLS also enforces principal and collection permissions. Apply explicit format, document, collection and page filters before ranking. |
| Hybrid retrieval | PostgreSQL full-text search over content, titles and sections provides independent sparse ranks, with extra weight for exact equipment identifiers. Dense retrieval uses cosine similarity and only compares the configured model's vectors. Exact mode matches a literal phrase or equipment identifier. |
| Rank fusion | Each branch and channel contributes `1 / (rrf_k + rank)` to its candidate. Fuse duplicate chunk IDs and use a stable ID tie-break. Comparison queries promote the first passage from each distinct source. |
| Reranking | An optional local MiniLM cross-encoder jointly scores the query and up to 16 candidate passages. Its score and the original RRF score remain inspectable. Exact search bypasses the cross-encoder. Default ranking uses hybrid RRF. |
| Evidence assembly | Reload live chunks with filename, document/version IDs, revision ordinal, generation, page, section and normalized character offsets. Passage excerpts are capped at 8,192 characters. Add at most two related chunks from the same generation, preferring the recorded parent, direct children and then adjacent passages on the same page and section. Aggregate document ranks over the authorized candidate window, counting up to three passage contributions per source. |

Document-level aggregation and passage ranking answer different questions. A document can appear in discovery even if its best passage falls below the passage display limit. Selecting it applies a document filter and searches its authorized passages. The source preview shows the matched passage, surrounding context, match channels and the version link. Ask Axios opens with the query as a draft. Universal Search keeps local navigation results synchronous and debounces cancellable sparse suggestions by 240 ms.

## Authorization, caching and operations

The only reusable query data is a 256-entry, two-minute in-process query-vector cache keyed by principal, tenant, workspace, model identity and a digest of the query. No ranked result, document, permission decision, source text or generated answer enters this cache. Search therefore discovers newly activated generations and responds to revocation even when the query vector is warm.

The public Reasoning gateway endpoint accepts a question and scoped filters. The gateway selects evidence, opens a fresh scoped transaction and reloads every evidence ID against the live generation immediately before dispatch. The private handler receives only server-selected excerpts and lineage through its existing service credential. The gateway repeats the access check before returning the response. A changed source returns 409. Ask Axios omits historical turns whose evidence has left the active generation and rechecks the full prompt's citation IDs before inference. Previously transmitted bytes cannot be withdrawn from a recipient. Historical citations retain Task 04's separate history semantics.

Concurrency is bounded per gateway process. Saturation returns 429 with Retry-After. Queries have an eight-second planning/execution budget, with remaining-time checks and PostgreSQL statement limits up to 2.5 seconds. Local ONNX inference has a four-second run limit. Model loading and runtime cleanup can add wall time. Hybrid search can continue with sparse results on an embedding dependency failure. A requested dense-only search returns 503 when the encoder is unavailable. A reranker failure retains fused ranks. The response trace reports degraded stages. Redis continues to enforce gateway quotas and rate limits.

The response includes a retrieval ID, stage durations, intent, number of branches, model IDs and dependency status. OpenTelemetry API instrumentation emits a parent search span and child stage spans when an SDK/exporter is configured by the host. The default installation needs no telemetry collector. Structured completion logs omit queries and source text.

## Configuration

| Setting | Behavior |
| --- | --- |
| `AXIOS_SEARCH_CONCURRENCY` | 1–32 concurrent retrievals per process, default 6. Admission waits up to 120 ms. |
| `AXIOS_SEARCH_CANDIDATES` | Per-channel, per-branch depth, default 24, capped at 80 and at least the requested result count. |
| `AXIOS_SEARCH_RRF_K` | Fusion denominator constant, 1–200, default 60. |
| `AXIOS_SEARCH_MIN_COSINE` | Dense similarity threshold, default 0.28. An exact equipment match can qualify independently. |
| `AXIOS_SEARCH_MIN_RRF_SCORE` | Optional post-fusion threshold, default 0. Thresholds depend on the number of channels and branches. |
| `AXIOS_EMBEDDING_LOCAL_DIR` | With Task 05's local provider, load a 384-dimensional CPU ONNX encoder and tokenizer from this directory. Configure the same immutable directory on the gateway and indexing workers. Without it, existing hash-vector indexes remain usable. The hash encoder requires lexical support in dense matching. |
| `AXIOS_RERANK_MODEL_DIR`, `AXIOS_SEARCH_RERANK` | Local pair-classification ONNX directory and opt-in `on` switch. Default is `off`. |
| `SERVICE_URL_REASONING`, `AXIOS_SERVICE_KEY_REASONING` | Approved private reasoning-service origin and existing service-boundary credential. The default development origin uses port 8002. |

For the evaluated learned semantic profile, install [CPU requirements](models-requirements.txt) in the gateway and worker environments. From the repository root run `python tests/retrieval/fetch_models.py`. It verifies hashes for two pinned model exports and tokenizers. Set the embedding directory to the absolute path of `tmp/task06/embed` and the reranker directory to `tmp/task06/rank`. For deployment, distribute the verified artifacts in immutable, access-controlled directories. Both profiles use CPU ONNX Runtime. The supplied quantized exports target AVX2. The encoder uses attention-mask mean pooling, L2 normalization and a 256-wordpiece window. The cross-encoder uses a 384-wordpiece pair window.

Both profiles identify the tokenizer and weights by content digest. Restart processes after changing immutable artifacts and use Task 05 reprocessing to publish embeddings in the new vector space. Old and new model scores are never mixed within a dense channel. The existing digest-bound Ollama embedding provider remains supported. Task 06 requires no schema migration or separate search database.

## API contracts

Business routes use the existing gateway session, workspace selection and query permission. Search and Reasoning POSTs require an Idempotency-Key UUID at the gateway.

| Endpoint | Request and response |
| --- | --- |
| `POST /api/v1/retrieve/search` | Accepts query, search_type (HYBRID, SPARSE, DENSE or EXACT), top_k (1–50), and optional filters containing document_id, collection_id, format or page. Returns the existing data.results, total_results, query, search_type and execution_time_ms fields, plus documents, status and trace. Each result carries source metadata, context, per-branch ranks, numeric scores and rank_position. total_results counts returned passages. |
| `POST /api/v1/retrieve/suggest` | Accepts a 2–200 character query, returns up to four visible passage destinations. Requires the search permission and application entitlement. Uses the principal/tenant rate limits without charging an AI turn. |
| `POST /api/v1/reason/reason` | Accepts query, optional filters and allow_external_knowledge=false. Requires search and assistant access. The gateway supplies a bounded, revalidated evidence list to the existing reasoning service. Client-supplied evidence and scope overrides are rejected. Returns the existing reasoning response envelope. |

An empty result reports insufficient_evidence. A short ambiguous term with multiple matching documents can report ambiguous. These are retrieval signals, not factual assessments of an answer. The display score for a cross-encoder result is a sigmoid-transformed logit and is uncalibrated. The trace retains the model identity and RRF score.

## Research decisions

- Vespa's phased ranking informed bounded first-stage candidate generation and expensive scoring on a short list. PostgreSQL already owns the scoped index and atomic activation pointer. The current experiment supplies no measurement justifying a second database. [Vespa](https://github.com/vespa-engine/vespa) · [Phased ranking](https://docs.vespa.ai/en/ranking/phased-ranking.html)
- FlagEmbedding separates embedding, reranking and evaluation. Axios follows that separation while using a smaller English CPU cross-encoder for this experiment. The two MiniLM exports were executed locally. BGE weights were reviewed as an alternative. [FlagEmbedding](https://github.com/FlagOpen/FlagEmbedding) · [Semantic model](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) · [Cross-encoder](https://huggingface.co/cross-encoder/ms-marco-MiniLM-L6-v2)
- Pyserini's use of reproducible queries, relevance judgments and independent sparse/dense runs informed the evaluation design. The Axios experiment operates on actual uploaded and activated enterprise records. [Pyserini](https://github.com/castorini/pyserini)
- Palantir Object Explorer informed the interaction from a filtered resource list to source inspection. Axios groups documents and passages and offers an explicit transition from discovery to Ask Axios. [Foundry Object Explorer](https://www.palantir.com/docs/foundry/object-explorer/overview/)
