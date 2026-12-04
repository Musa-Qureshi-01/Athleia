# Graphify Knowledge Service

The private Knowledge Service runs Graphify 0.9.125 headlessly and persists its projection in Neo4j Community. PostgreSQL owns document access, evidence generations, reviewer decisions and asset identity. [Deployment and recovery](operations.md) · [Evaluation](verification.md) · [Master ERD](../database/master-erd.md)

## Upstream implementation and compatibility

The official distribution is `graphifyy`. The tested wheel declares Apache-2.0 and retains an MIT license for earlier contributions. Its NOTICE, LICENSE and LICENSE-MIT ship in the installed distribution. PyPI attests the 0.9.125 release to the upstream publishing workflow. The release supports Python 3.11.5 through 3.14. Axios exercised Python 3.12, Neo4j driver 5.28.2 and the digest-pinned Neo4j 5.26 Community image. Each dependency retains its own license. [Graphify source](https://github.com/Graphify-Labs/graphify) · [Graphify release and provenance](https://pypi.org/project/graphifyy/0.9.125/) · [Official documentation](https://docs.graphify.com/) · [Neo4j Python manual](https://neo4j.com/docs/python-manual/current/)

| Upstream component inspected | Axios use |
| --- | --- |
| extractors.markdown.extract_markdown | Generates a Graphify extraction from controlled Markdown representing source structure, figure references and evidence-local identifiers. Treats uploaded links as data. Filenames passed to the extractor are service-owned temporary paths. |
| llm.extract_files_direct | Optional headless semantic extraction through an explicitly configured loopback Ollama endpoint. Receives the individual chunk as text. Model-proposed facts require review even if the model classifies a link as EXTRACTED. |
| build.build_from_json | Constructs a directed graph from Graphify structure, validated domain triples, tabular readings and optional semantic candidates. Stable Axios keys replace temporary-path-dependent IDs. |
| cluster.cluster | Discovers communities in the bounded, authorized result. The upstream package supports Leiden and a Louvain fallback. Community numbers apply only to that returned graph. |
| export and query modules | Upstream supports file exports and querying a complete graph. The service uses its own scoped Bolt persistence and evidence allowlist. A whole-corpus export or unrestricted graph query would cross document ACL boundaries. |

## Processing and lineage

1. A Task 05 generation activates in PostgreSQL. The document trigger increments its desired graph revision in the same transaction. Archival, deletion, restoration and reviewed asset assignments also enqueue updates.
2. The Knowledge Service claims one document using a fenced lease. Its restricted login can call claim, snapshot, renew and complete. A snapshot contains only the effective version/generation, normalized chunks, section paths, extracted identifiers, source block kind and page-local figure references. Spreadsheet text retains row and unit boundaries. OCR labels already extracted from engineering drawings remain source evidence. Binary originals and thumbnail bytes stay in the document system.
3. Graphify extracts structural relationships and builds the directed graph. The industrial adapter maps explicit predicates such as feeds, monitors and isolates, retains modal language as INFERRED and associates simple numeric table rows with their units. The optional model adds candidates. Canonical asset UUIDs come from Task 06A's reviewed bindings. Unresolved identifiers remain occurrence-local. Equal labels in different documents do not merge assets.
4. The worker writes a whole document projection atomically. A unique document key and monotonic revision fence order writes. A source deletion writes a newer empty projection. A late job cannot resurrect deleted facts. PostgreSQL acknowledges a revision after the Neo4j commit. Transient failures retry with backoff and eight exhausted claims leave the document for operator replay.
5. Graph facts carry the owning chunk, confidence, extraction origin, participant occurrence IDs, source block reference where available, and every evidence ID needed for authorization. Historical imported edges preserve their IDs and existing confirmation. A legacy co-mention represents an inference. Reviewing a candidate records an attributable decision in PostgreSQL. A rejected assertion drops out of discovery and retrieval.
6. The gateway constructs a maximum 128-chunk live window under RLS. Cross-document expansion follows reviewed canonical assets. Neo4j retrieves only facts in the same tenant/workspace whose complete proof set fits that window. The Knowledge Service traverses this authorized subgraph for at most three hops and returns at most 400 facts. The gateway rechecks returned evidence before releasing it. Community membership and display labels derive from the allowed facts.

## Graph model

| Neo4j element | Key and purpose |
| --- | --- |
| GraphDocument | Unique tenant/workspace/document key. Holds the latest applied revision, including a tombstone fence after deletion. |
| GraphFact | Unique scoped assertion key. Stores relation, confidence, origin, subject/object display labels, proof IDs, chunk and review eligibility. Compound index on scope and chunk supports scoped reads. |
| GraphEntity | Unique scoped canonical asset, evidence occurrence or chunk-local concept key. Contains no globally visible display metadata. |
| OWNS, SUBJECT, OBJECT | Document owns fact; fact points to its typed subject and object. Replacing a document removes its previous assertions and cleans orphaned graph endpoints. |

| Properties | Stored representation and meaning |
| --- | --- |
| GraphDocument.key, revision, lock | String composed of tenant/workspace/document UUIDs, monotonically applied PostgreSQL revision (integer), and write lock counter (integer). A tombstone retains the document fence. |
| GraphEntity.key | String composed of tenant/workspace/endpoint UUIDs. The endpoint is a canonical asset, evidence occurrence, passage or chunk-local concept. Labels are evidence-scoped. |
| GraphFact.key, scope, id, chunk, proof | Scoped assertion key, tenant/workspace prefix, assertion UUID, owning chunk UUID and required evidence UUID array. UUIDs are stored as strings in Neo4j. |
| GraphFact.a, b, am, bm, al, bl | Subject/object endpoint IDs, optional supporting mention IDs and display labels from the owning assertion. Missing mention properties indicate structural or conceptual endpoints. |
| GraphFact.kind, origin, confidence | Directed predicate, extraction origin and Graphify confidence classification. Origin distinguishes markup, industrial grammar, table observations, semantic extraction and imported history. |
| GraphFact.source_ref, quote | Task 05 source block ordinal where available and a short verbatim span when supplied by the deterministic adapter. The gateway looks up page, version, generation and offsets under RLS. |
| GraphFact.uncertain, verified | Boolean flags for review eligibility and imported confirmation. Current accepted or rejected decisions are joined from PostgreSQL for each request. |

## Application contracts

- `GET /api/v1/ingest/graph?document_id=<uuid>` accepts an optional seed UUID, depth 1–3, relation and uncertain flag. Returns nodes, relationships, a chunk-keyed authorized source map and truncation status. Inaccessible documents return 404. A missing graph dependency returns 503. An indexed document awaiting synchronization can return an empty graph.
- `PUT /api/v1/ingest/graph/review` accepts chunk_id, fact_id and a decision of accepted or rejected. Requires the Documents entitlement, upload rights and organization.manage or personal account.manage. The service checks that the identified assertion belongs to that evidence. The gateway never accepts a caller-supplied proof window.
- `GET /api/v1/ingest/entities/{id}/neighbors` keeps the legacy response shape. During backfill the existing endpoint can read the retained legacy assertions. With graph discovery enabled, the service derives neighbors from the authorized Graphify projection.
- The private `POST /internal/graph/window` contract receives server-selected scope, chunk IDs, seeds and chunk-bound review decisions over the existing service-credential boundary. Cap output before presenting labels, degree or communities. Keep the private port and Bolt off public routes.
- Hybrid search adds a GRAPH channel when enabled. Candidate evidence comes from graph paths seeded by leading search hits. Exact, sparse and dense-only modes retain their prior contracts. A graph outage leaves hybrid scoring available with a degraded trace. Graph support IDs travel with the ranking provenance. The Reasoning handoff revalidates them before and after dispatch. Ask Axios records dependent citations. Both consume authorized passages.
- Maintenance, Compliance, Telemetry and Investigations should reference the existing canonical asset UUID and immutable evidence reference. An MCP tool must call the authorized gateway under its delegated principal. Cache graph views only within the caller's authorization context, or recompute as this service does. [Domain integration contracts](../database/integration.md)

## Limits

The deterministic profile extracts structure, identifiers, simple table observations and a bounded English predicate vocabulary. A figure link identifies its source page and block. It does not certify flow connectivity or reconstruct drawing geometry. The semantic profile can broaden coverage, but model quality, latency and token charges depend on the chosen deployment. The interactive graph caps display at 32 nodes. Larger documents may require narrowing the view. PostgreSQL evidence remains accessible through the version inspector.
