# Search, graph and citations

POST /api/v1/retrieve/search requires a verified session, the search entitlement, query.run and the Task 03 quota reservation. The caller supplies query text, SPARSE, DENSE or HYBRID, and top_k from 1 to 50. It cannot supply a tenant, alternate index, object key, candidate list or model vector. Tenant and workspace come from the verified transaction.

The repository joins currently readable documents to chunks using the tenant ID, workspace ID and active version ID together. Database policies also protect direct chunk reads. Ranking happens within this relation. Limits apply after authorization. The returned total_results is the number returned on this page. Ties use chunk UUID. Blank areas and failed or partially indexed generations produce no searchable chunks.

| Mode | Computation |
| --- | --- |
| SPARSE | PostgreSQL simple-dictionary plainto_tsquery, ts_rank_cd, exact uppercase technical identifier and case-insensitive title substring. Exact identifiers receive three points and a title match one point. |
| DENSE | Cosine similarity for the normalized 384-dimensional axios-hash-v1 encoder. Values are stored as real arrays with a dimension check. An installed pgvector extension at migration time selects its exact cosine-distance operator. The native fallback computes an exact dot product and vector norms. |
| HYBRID | Sparse signals plus nonnegative cosine similarity among the authorized active chunks. This baseline has no calibrated relevance threshold. |

fts and identifier GIN indexes support selective predicates. Scoped B-tree indexes support document, version and chunk lookups. The planner may choose a scoped scan when titles and multiple signals are combined. Dense search is exact and has no ANN index. Future approximate indexing should first measure recall after restrictive ACL filters, against this exact baseline. Changing preprocessing or embedding model requires a distinct registry entry and a complete generation before switching. [PostgreSQL text search](https://www.postgresql.org/docs/18/textsearch.html) · [pgvector filtering and exact search](https://github.com/pgvector/pgvector) · [Supabase vector indexes](https://supabase.com/docs/guides/ai/vector-indexes)

Search returns stable chunk, document and revision UUIDs, source title, page, section, character offset, text and score. A citation joins back to that exact chunk. Historic chunks require current source permissions. A one-hop graph query requires an accessible starting entity and checks live evidence and both endpoints before returning up to 50 edges. Co-mention expresses a machine suggestion.

The assistant records all excerpts sent to inference plus the evidence dependencies of earlier assistant turns included in the prompt. These are context receipts. They establish which evidence was available to the model. Claim-level verification belongs to Task 07. Source permission changes suppress the entire affected answer, including its snippets, on subsequent history reads. Purge redacts that answer before deleting evidence links. Previously delivered downloads, user-entered text and copies made outside the system are outside this mechanism.

The authorized retrieval and inference paths do not cache source text or model output across requests. Pooling reuses connections with transaction-local identity settings. Changes to roles, ACLs, membership, active revision or lifecycle take effect on subsequent authorized reads. A future shared cache needs tenant, workspace, principal/effective policy generation, corpus generation and model identifiers in its key, with explicit invalidation for each change.
