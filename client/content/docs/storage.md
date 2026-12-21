# Data architecture

PostgreSQL holds workspace identity and source authority. Other stores serve specific retrieval, media or operational needs.

## Trace a citation

A tenant and workspace scope the document. Each version references an immutable private object. The worker publishes structured content and chunks for an index generation. A conversation contains ordered messages. Citations link an answer to chunk identifiers, which can be rechecked against current access.

The `knowledge.live_passages` view supplies searchable rows. A row in document history alone cannot establish that its content remains eligible for a new answer. See [Workspace isolation](/docs/isolation).

## Choose the right store

- **PostgreSQL** holds memberships, access policies, documents, search data, conversations, job leases, assessments, workflow checkpoints and notification records. The migration set includes pgvector support.
- **Private local storage or S3** holds original files. The gateway resolves the object after checking the database row.
- **Redis** supports limits and temporary room bindings. Restoring a file cannot restore a voice session.
- **Neo4j** serves graph projections. Authorized source passages in PostgreSQL constrain graph reads.
- **OpenMetadata** owns its native catalog, index and ingestion workflows. AxiosAI stores registration, encrypted credentials and links to workspace assets.

## Recover consistently

Coordinate database and object backups. After restore, check that a known version downloads and its passages resolve. Reconcile graph revisions before enabling graph reads. Review [migration history](/docs/database) before reconnecting writers.
