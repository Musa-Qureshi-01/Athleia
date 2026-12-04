# Axios database architecture

PostgreSQL owns identity, tenancy, resource permissions, immutable source registration, indexing jobs, evidence, conversations, reviewed assets and industrial operations. The optional legacy bootstrap adds public tables. Task 06A added the reviewed asset registry. Task 08 added durable graph synchronization and evidence-bound reviews. Task 09 added telemetry, maintenance and compliance records. Neo4j holds the rebuildable Graphify projection.

| Document | Contents |
| --- | --- |
| [Current-state ERD](current-erd.md) | Physical baseline captured before implementing the migration |
| [Master ERD](master-erd.md) | Installed relationships and dependency direction for planned services |
| [Complete dictionary](dictionary.md) | Live catalog export with types, defaults, generated expressions, keys, indexes, grants and RLS predicates, including the optional legacy schema |
| [Ownership matrix](ownership.md) | Writers, scoped readers, legacy authorities and migration boundaries |
| [Integration guide](integration.md) | Asset review API, evidence contracts, eleven future service boundaries, connector synchronization and event delivery |
| [Security, migrations and operations](operations.md) | Deployment order and rollback, role separation, transactions, pooling, retention and recovery |
| [Graph projection](../task08/README.md) | Graphify processing, Neo4j keys, guarded traversal, backfill and restart recovery |
| [Industrial operations](../task09/README.md) | Asset-linked observations, maintenance assessments, versioned requirements and review workflow |
| [Verification and benchmarks](verification.md) | Populated migration and restore, access and concurrency checks, measured query plans, regressions and limitations |

## Findings and decisions

| Observed baseline | Resolution |
| --- | --- |
| Task 03 already unifies scope under tenancy. Organization membership and a personal account carry different invariants. The legacy public schema uses strings for entities handled by UUIDs in the governed domains. | Keep the two identity realms and the shared scope model. Preserve legacy rows and identifiers. Link verified identities via the existing reviewed import. No mass renaming or cross-realm deduplication. |
| Legacy retrieval, assistant and ingestion repositories duplicate some concepts in knowledge. Their identifiers, permission assumptions and lifecycle differ. | The gateway's governed APIs read knowledge. Private service records keep their original authority. Future integrations use typed IDs or a reviewed external mapping. No destructive merge of service history. |
| The graph creates one identifier occurrence for each supporting chunk. A matching tag can describe two different assets, or one physical asset can appear under several labels. | Store the reviewed site and local key once in assets.registry. A scoped binding points to the exact occurrence and reviewer. Reprocessing creates new evidence requiring review; existing asset IDs are reusable. The database enforces one decision per occurrence. |
| Artifact and chunk FKs validated the revision but could admit a generation mismatch. Lease fields permitted inconsistent running states. Registered source fields relied on grants and writer convention for immutability. | Validate a version/generation/chunk FK, require structured artifacts to have an anchor, validate the running fence, and reject edits to the original's registered identity and storage metadata. Publication still updates status and active generation atomically. |
| Task 06 repeated the active version and generation join in candidate ranking, contextual lookup and evidence revalidation. Historical conversation citations need a different lifetime. | Route the retrieval queries through knowledge.live_passages. Retain immutable chunk IDs for citation history. The live view inherits caller privileges and filters the selected tenant and workspace. |
| Structure preview filtered by version and generation without a matching index. Queue admission counted by tenant using the global poll index. Private history sorted by last activity while its listing index ordered by creation. | Add two workload-specific indexes and replace the conversation listing index. Evaluate the selected workspace permission once per listing statement and compare each row with the authorized scope. Keep the global poll index for worker leasing. Measure all three paths against the same populated database before and after the migration. |
| Source identity, checkpoint, secret references and external mappings already exist. Embedded vectors are one-to-one with published chunks for the implemented model profile. | Reuse those contracts. Preserve model ID and dimensions on every generation. Keep parser-specific structure in bounded JSONB and use typed relational keys for ownership and evidence. |
| Several existing uniqueness constraints overlap globally unique UUIDs. | Keep the scoped unique keys targeted by composite FKs. They prove matching workspace and tenant, including on privileged maintenance writes. Retain the older artifact-to-chunk FK for historical artifacts with no generation. |

## Audit scope

The audit used the Task 03–06 architecture, data dictionaries, migration and implementation reports, all ten prior migration files, the legacy schema, service ORM declarations, gateway authorization, transaction pool, retrieval SQL, ingestion and conversation code. The baseline catalog was inspected on PostgreSQL 18 after applying migrations to a disposable cluster. The dictionary was generated after a second installation with the legacy bootstrap present. Production databases, customer records and managed vaults were outside this inspection.

To regenerate the dictionary, set AXIOS_CATALOG_DSN to a read-only catalog login on the intended migrated installation and run `python database/catalog.py` from the repository root. The generator queries catalog metadata. A clean installation omits the optional public legacy section.

[Task 03 identity](../task03/foundation.md) · [Task 04 knowledge](../task04/foundation.md) · [Task 05 ingestion](../task05/README.md) · [Task 06 retrieval](../task06/README.md)
