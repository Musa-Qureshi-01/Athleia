# Database migrations

The release migration runner applies ordered SQL files and records their checksums. Use it with a fresh database or one already tracked by the release ledger.

## Initialize a fresh database

1. Start the [local stores](/docs/development). Confirm the target is a disposable development database and pgvector is installed and available for the target server.
2. In a dedicated migration shell, set `AXIOS_MIGRATION_DSN` to the authorized migration connection. Keep that credential out of runtime shells.
3. From the repository root run the migration prefix through the current Data Intelligence file.

```bash
python database/release_migrate.py --through 014_01_data_intelligence.sql
```

Expect **Schema verified through** followed by the filename. Repeat the same command on a disposable target to check ledger replay. The runner stops on modified files, gaps or an untracked existing database.

## Provision runtime logins

Create separate restricted logins inheriting only their respective roles. Use `axios_runtime` for the gateway, `axios_index_worker` for indexing, `axios_knowledge_monitor` for optional monitoring and `axios_graph_worker` for graph projection. Exclude elevated privileges, RLS bypass and schema ownership. Assign the corresponding [connection settings](/docs/configuration).

## Upgrade populated installations

Back up first. Reconcile untracked schemas with their applied migration history before adopting a ledger. For a pre-graph deployment, stop at `008_01_graph.sql`, keep graph reads disabled and run the [projection worker](/docs/knowledge). Verify backfill and reconcile active versions before applying `008_02_cutover.sql` and later files. The cutover checks for missing projections.

Do not substitute the legacy `supabase_schema.sql` snapshot for the reviewed migration series.
