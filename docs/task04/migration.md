# Migration and recovery plan

Apply the four 003 migrations in order, then the versioned 004 migrations with ON_ERROR_STOP. Rehearse on a disposable PostgreSQL cluster and a separately initialized database containing the prior public schema and Task 03 foundation. Record each completed transaction in the deployment's migration ledger. Snapshot PostgreSQL and the private object root before cutover.

Legacy ingestion document IDs, versions and storage paths require a reviewed map to a verified tenant, workspace and uploader. For each verified source, read its bytes through the old private backend and import in original revision order, recording the source ID, checksum and new version ID in the operator's reconciliation manifest. Validate the byte count and checksum before making a collection visible. Preserve the old index until the new generation is activated. Regenerate search vectors and keyword terms. Never derive ownership from a filename, email or folder name.

For legacy conversations, reconstruct the old Task 03 owner hash from verified tenant and principal pairs; require an explicit workspace when a tenant has multiple workspaces. Keep ambiguous transcripts read-only in the legacy system, and quarantine citations that only identify a title. Preserve original messages, timestamps and evidence mappings in the export. Browser fixtures, object URLs and sample package archives do not supply ownership evidence.

On rollback stop admissions and workers, retain objects and job state, and switch to maintenance mode. Restore a paired snapshot into isolated storage, reconcile later committed uploads and conversations, then switch the connection. Restoring the old tenant-only discovery endpoint over restricted documents would disclose private records. Do not drop the previous tables at cutover. Hosted deployment, elevated-role reviews, recovery points and bucket policy checks are independent release gates.

## Recorded local inventory

The checked-in ingestion, retrieval and assistant axios_main.db files were inspected with SQLite mode=ro. Each contained zero user tables. There were no local rows in those files to backfill. Existing service models and the legacy public Supabase schema still describe other deployment paths. Live databases and operator object roots were outside this inventory.

| Migration | Transaction |
| --- | --- |
| 004_01_resources | Create the private schema, resource tables, scoped relationships, helpers, grants and RLS. |
| 004_02_lifecycle | Register and complete uploads, manage grants and document lifecycle, guard history and choose the cosine implementation. |
| 004_03_processing | Create the worker role, claim and finish protocol, retries and live graph policies. |
| 004_04_contracts | Add connector registries, collection/job management, private ordered turns and scoped lookup indexes. |
| 004_05_provenance | Add page view, artifact contract, digest and extraction metadata, monitor role and queue health. |

Use a pre-migration backup and an external migration ledger. Stop on the first SQL error. A failed file rolls back its own transaction. Repair and retry that version. Precheck required role-creation privileges and extension availability on hosted PostgreSQL. Do not apply a down migration that drops live knowledge.

Validation queries for an operator include:

```sql
select tablename,rowsecurity from pg_tables where schemaname='knowledge' order by tablename;
select count(*) from knowledge.documents d left join knowledge.versions v
 on (v.tenant_id,v.workspace_id,v.document_id,v.id)=(d.tenant_id,d.workspace_id,d.id,d.active_version)
 where d.active_version is not null and (v.id is null or v.state<>'indexed');
select state,operation,count(*) from knowledge.jobs group by state,operation;
select backend,bucket,state,count(*),sum(bytes) from knowledge.versions group by backend,bucket,state;
```

Record legacy counts and unresolved source mappings independently of new-row counts. Before switching a populated deployment, verify ownership for every imported document and chat, reconcile digests and message/citation counts, and complete positive and denied reads as restricted logins.
