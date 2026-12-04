# Knowledge data dictionary

PostgreSQL 18 is the reference installation. All resource IDs are UUIDs. Tenant and workspace keys resolve to Task 03 tenancy records. Composite foreign keys enforce scope for descendants. Times are timestamptz. RLS applies to the runtime login. Migration owners and backups require separate access controls.

| Relation in knowledge | Identity, ownership and relationships | Lifecycle and integrity |
| --- | --- | --- |
| collections | UUID, creator principal, tenant, workspace, name and description | Private by default. Organizational creators can publish or grant read access. Archiving blocks access to descendants. |
| documents | UUID, authenticated creator, scope, optional collection, title, visibility | Active, archived or deleted. The active version FK includes the document ID. New revisions keep the same logical ID. |
| grants | UUID, exactly one collection or document, exactly one principal or organization role | Unique grant tuple including nulls. Creation validates current membership. Revocation deletes the grant. |
| versions | Version UUID doubles as upload session and original-file registry ID. Scope, parent, ordinal, creator, filename, backend, bucket, bytes, SHA-256 and registration parameters | Unique ordinal per document and request key per scope/creator. Registration expires after 30 minutes. Once stored, original bytes are immutable. |
| jobs | UUID, scoped version FK, operation, state, scheduled time, lease, lease expiry, attempts and last error code | At most one index operation and one purge per revision. Partial polling index. Failed jobs remain inspectable. |
| models | Model ID encodes the version. Provider, preprocessing, dimension, metric and lifecycle | Shared read-only reference data. Only the 384-dimensional hash encoder has an implementation. |
| chunks | UUID, scoped version, ordinal, section, page, source character offset, content checksum, extraction profile, time and identifiers | Unique version/ordinal. Stored text-search vector, identifier GIN and validated 384-value embedding. Chunk text and model output share the transaction that activates a version. |
| pages | Invoker-rights view over readable chunks grouped by scope/version/page | Reports first/last indexed offsets and chunk count. Empty source pages have no rows. The original file preserves whitespace. |
| artifacts | UUID, version, optional same-version chunk, extraction profile, kind, media type, size and digest | Registry contract for derived binaries. This text parser emits no derived binaries. Future writers must couple object creation and cleanup to the version. |
| conversations | UUID, tenant, workspace, initiating principal, title, timestamps and archive flag | Private to owner. Archive removes it from history. |
| messages | UUID, scoped parent, ordinal, role, content, state, request key, model and creation time | Unique order and per-turn role. Pending, complete and failed are persisted. Reads also require access to every evidence dependency. |
| citations | Message and ordinal form the key. Both message and chunk FKs include tenant and workspace. | Resolves exact historical chunk, revision, section, page and character offset. |
| entities | UUID, scope, evidence chunk, kind, normalized name and confirmation flag | Unique name/kind per evidence chunk. Suggestions remain separate across documents. |
| edges | UUID, scope, source and target entity FKs, evidence chunk, kind and confirmation flag | Unique evidence-backed relation. Active-source ACLs apply at both endpoints. |
| sources | UUID, scope, owner, connector, external resource identity, configuration and credential reference UUIDs | Disconnected initially. Stores sync state, opaque checkpoint and timestamps. |
| external_resources | Stable source + external key, scoped document FK and external revision | Source identity survives renames. Consumers must durably apply a revision before advancing its checkpoint. |

Task 03 owns principals, sessions, memberships, entitlements, workspaces, audit events, rate policies and the quota ledger. The runtime receives SELECT plus narrowly scoped mutation functions and selected column grants. The worker receives only the job RPCs. Inspect exact types, defaults, constraints, indexes, RLS policies and effective privileges in the migration SQL and PostgreSQL catalogs. No browser or Supabase API role receives a knowledge-schema grant from these migrations.
