# Operational runbooks

## Prepare or roll a release

1. Stage separate HTTPS WorkOS callbacks and identities, PostgreSQL verified TLS, Redis TLS, object storage, scoped service tokens, provider credentials and VPC-level service access. Export runtime secrets to a private gateway env file outside the checkout and pass its absolute path as `AXIOS_GATEWAY_ENV_FILE`. Start from [the environment example](../../infra/release/gateway.env.example).
2. Build and scan immutable Console and gateway images. Assign only their digests to `AXIOS_CONSOLE_IMAGE` and `AXIOS_GATEWAY_IMAGE` in the release file. Validate Compose with `config --quiet`. Avoid printing resolved configuration because it can contain secrets.
3. Back up data before DDL. Run `python database/release_migrate.py --through 012_03_ticket_events.sql` using the isolated migration credential in `AXIOS_MIGRATION_DSN`. This command fingerprints files and fails on edited migrations, drift, an active migrator or an untracked existing database. Adopt an existing database ledger only after verifying the exact applied history. Complete the [Graphify backfill](../task08/operations.md) before applying the Task 08 cutover on populated data.
4. Start the candidate in staging with `docker compose -p axios-staging --env-file <private-release-file> -f infra/compose.release.yml up -d --scale gateway=2 --wait`. Put the loopback edge behind an authenticated, health-aware TLS ingress. Enable monitoring using `-f infra/compose.observability.yml` and private metrics and Grafana password files. Deploy workers separately using scoped credentials. Keep the public release gated by [open blockers](release-blockers.md).
5. Validate health, both identities, upload/index/retrieval, secure cookies, notifications, graph and spoken answers. The [rollout script](../../infra/release/rollout.sh) takes the candidate and previous digest-pinned release files. It runs an explicit health gate and restores the previous runtime images on failure. Review schema compatibility before rollout. Image rollback keeps the applied schema.

## PostgreSQL restore and disaster recovery

Use protected `PGSERVICE` and passfiles or the approved backup service. Periodically take a custom-format logical dump, preserve the credential-free role definitions and rehearse a restore to an isolated instance. Example commands use distinct service definitions:

```sh
pg_dump --dbname=service=axios_backup --format=custom --file=axios.dump
pg_restore --dbname=service=axios_isolated_restore --exit-on-error axios.dump
```

For production point-in-time recovery, retain encrypted base backups and continuous WAL plus independently versioned object storage. Verify timestamp alignment, restricted role membership, migrations, tenant counts, source objects, retrieval and active job leases before connecting restored workers. Rebuild Neo4j from the PostgreSQL projection queue as needed. Restore short-lived Redis state only if still valid, and force new sessions when restoring earlier identity state. Initial targets are RPO 5 minutes and RTO 30 minutes. A logical restore smoke is not a production recovery timing measurement. [PostgreSQL PITR](https://www.postgresql.org/docs/18/continuous-archiving.html)

## Degradation and incident response

- **Gateway replica down**. Check `/livez` and `/readyz`, remove the replica at the health-aware ingress and allow its request drain before restart. Confirm rates and pool pressure recover.
- **Redis down**. Admission and room creation fail closed. Recover the authenticated primary, inspect role and TLS settings, then verify rate-limit and quota paths before lifting the incident.
- **Index queue growing**. Check pending age, active leases, provider and parser error codes and worker saturation. Add bounded parser capacity on a dedicated host. Retry only after correcting the cause. Keep terminal failures for review.
- **Speech or inference down**. Inspect provider and tenant quotas first. The Console can retain the grounded text and citations through a playback error. Keep production speech providers and model selections independently configurable.
- **Credential or data exposure**. Restrict ingress and revoke the affected realm or service grant. Rotate only validated credentials, retain protected audit metadata and verify both account classes after recovery.
