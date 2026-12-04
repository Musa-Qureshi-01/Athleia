# Entity relationships

## Before migration

```mermaid
erDiagram
 PRINCIPAL ||--o{ MEMBERSHIP : holds
 ORGANIZATION ||--o{ MEMBERSHIP : governs
 PRINCIPAL ||--o| ACCOUNT : owns
 ORGANIZATION |o--o| TENANT : owns
 ACCOUNT |o--o| TENANT : owns
 TENANT ||--o{ WORKSPACE : contains
 TENANT ||--o{ USAGE_EVENT : charged
 LEGACY_DOCUMENT ||--o{ LEGACY_VERSION : contains
 LEGACY_DOCUMENT ||--o{ PROCESSING_JOB : processed
 LEGACY_CONVERSATION ||--o{ LEGACY_MESSAGE : contains
 LEGACY_MESSAGE ||--o{ LEGACY_CITATION : cites
```

Legacy vector, BM25 and graph records have no FK to an authorized workspace resource. Task 03 foundations and public legacy tables are retained.

## Target

```mermaid
erDiagram
 WORKSPACE ||--o{ COLLECTION : organizes
 COLLECTION |o--o{ DOCUMENT : contains
 WORKSPACE ||--o{ DOCUMENT : owns
 PRINCIPAL ||--o{ DOCUMENT : creates
 DOCUMENT ||--o{ VERSION : revisions
 DOCUMENT ||--o{ GRANT : shares
 VERSION ||--|| FILE_OBJECT : registers
 VERSION ||--o{ JOB : schedules
 VERSION ||--o{ CHUNK : produces
 MODEL ||--o{ CHUNK : embeds
 CONVERSATION ||--o{ MESSAGE : contains
 MESSAGE ||--o{ CITATION : uses
 CHUNK ||--o{ CITATION : locates
 CHUNK ||--o{ ENTITY : evidences
 ENTITY ||--o{ EDGE : endpoint
 SOURCE ||--o{ EXTERNAL_RESOURCE : tracks
 DOCUMENT ||--o{ EXTERNAL_RESOURCE : maps
 VERSION ||--o{ ARTIFACT : derives
 CHUNK |o--o{ ARTIFACT : anchors
 VERSION ||--o{ PAGE_VIEW : groups
 CHUNK ||--o{ EDGE : evidences
```

Collections, logical documents, version/object registration, document grants, durable jobs, chunk provenance, embedding registry, private conversations, messages, citations, entities and edges are required here. Upload sessions and file registry are represented by the version row before completion. Page numbers and exact source character ranges live on chunks. This generation produces one embedding per chunk. The durable job row owns attempt count, last failure and lease. The page view, derived-artifact registry, source mappings and sync checkpoints are implemented. Page layout geometry, connector writers, multiple embeddings per chunk and immutable attempt traces are later extensions. An additional outbox and nested collections are unnecessary for the initial pipeline. Task 04 changes application access paths and leaves Task 03 entity definitions intact.

## Industrial extension contracts

A future industrial resource has one stable UUID inside its tenant and workspace. Services reference that ID when attaching an operational projection. Each projection also needs a lifecycle, owning principal or controlled service identity, ACL and evidence links with the same scoped keys. Draft, confirmed, retired and deleted must be explicit. Retiring an asset preserves historical evidence.

| Planned resource | Relationships and authorization |
| --- | --- |
| Asset and equipment | An asset may contain components. A reviewed alias maps evidence-backed identifiers to an asset. Never auto-merge by name. |
| Maintenance record and inspection | Reference an asset, date, responsible principal and immutable source evidence. Restrict work and attachments independently. |
| Compliance assessment | Version the assessed requirement, finding, evidence and reviewer decision. Readers need the assessment permission and access to cited material. |
| Investigation and issue | Link authorized assets, findings and source revisions. Bound graph walks and suppress restricted endpoints. Track resolution and retained history. |
| Telemetry source | Bind an external resource key and checkpoint to an asset. Credentials remain secret-store references. Retention, sampling, signal permissions and time-series capacity are future deployment decisions. |

Connector writers must deduplicate by source/external key and external revision, close access on permission loss, tombstone an externally deleted document, then commit its durable checkpoint. Existing connector integrations require explicit source-identity mapping before they may publish into these tables. The current migration creates no external connections.
