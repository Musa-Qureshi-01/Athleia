# Local deployment and recovery

## Start the service

The [Axios Compose project](../../infra/README.md) starts PostgreSQL, Redis and Neo4j together for local development. Use the standalone Neo4j command below when running a separate graph fixture.

Use the existing Task 06A PostgreSQL installation, the gateway runtime login and the Knowledge Service. Install the service requirements in its Python environment. Configure variables from infra/.env.example for their owning processes. The gateway needs AXIOS_GRAPH_ENABLED, SERVICE_URL_KNOWLEDGE and the existing private Knowledge Service key. Do not send the graph worker DSN or Bolt password to the gateway, browser, or other applications.

1. Start Neo4j through the Axios Compose project or run a dedicated instance with `docker compose -p axios-knowledge --env-file <private-env-file> -f infra/compose.graph.yml up -d --wait`. Set AXIOS_NEO4J_PASSWORD in the private environment file. Bolt binds to loopback on port 7687 by default, and the data directory uses a Docker volume. The health check authenticates and executes a query. Load the same password into the Knowledge Service environment. Rotate an existing credential through Neo4j before updating the environment files.
2. Apply database/migrations/008_01_graph.sql with the PostgreSQL migration owner. Provision a dedicated LOGIN inheriting only axios_graph_worker; grant no table access, ownership or elevated roles. Supply its DSN as AXIOS_GRAPH_DSN to the Knowledge Service. Keep AXIOS_GRAPH_ENABLED off on the gateway during backfill.
3. Set AXIOS_NEO4J_URI (for a same-host development service, bolt://127.0.0.1:7687), AXIOS_NEO4J_USER and AXIOS_NEO4J_PASSWORD on Knowledge Service. Run its existing FastAPI application. Its lifespan starts the worker when AXIOS_GRAPH_DSN is configured and mounts the private graph endpoint when AXIOS_NEO4J_URI is configured. One consumer runs per application process. Multiple consumers use PostgreSQL SKIP LOCKED and independent revision fences. Service restarts reuse the durable queue and named volume.
4. Inspect the queue with a migration/operations login. Wait for backfill and reconcile representative documents, legacy co-mentions and inactive-source denials. Apply database/migrations/008_02_cutover.sql. It takes a short document lock and refuses to retire the PostgreSQL relationship builder while a registered active version lacks an applied projection. The indexer continues to create evidence occurrences needed for Task 06A identity. Its old relationship-construction loop is removed. Set AXIOS_GRAPH_ENABLED=1 on the gateway. The private credential AXIOS_SERVICE_KEY_KNOWLEDGE must match on both services and contain at least 32 characters.
5. For optional semantic candidates, install the declared Graphify Ollama extra, start a local Ollama model and set AXIOS_GRAPH_OLLAMA_MODEL plus an explicit loopback OLLAMA_BASE_URL ending in /v1. The default worker profile uses no inference endpoint. Keep retries and per-call model timeout bounded relative to the five-minute queue lease.

For example, a PostgreSQL administrator can provision the service login interactively after 008_01. Use psql's password prompt and place the resulting connection string in the Knowledge Service secret store.

```sql
CREATE ROLE axios_graph_service LOGIN NOSUPERUSER NOBYPASSRLS
  NOCREATEDB NOCREATEROLE NOREPLICATION IN ROLE axios_graph_worker;
\password axios_graph_service
```

The Knowledge Service owns the pooled Neo4j driver, with a maximum of 12 connections per application process. PostgreSQL scope and RLS remain at the gateway. The protected worker functions only release the claimed document snapshot. Use a private network, TLS and managed credentials for a multi-host deployment. Dev Compose publishes no Neo4j HTTP console.

## Monitor and reconcile

```sql
SELECT count(*) FILTER (WHERE applied < revision) AS behind,
       count(*) FILTER (WHERE applied < revision AND attempts >= 8) AS exhausted,
       min(available_at) FILTER (WHERE applied < revision) AS next_due
FROM graph.sync;
```

A worker can lose the acknowledgement after successfully committing Neo4j. The next claim retries the same revision and the Neo4j fence makes it idempotent. A superseding activation can invalidate an in-flight snapshot. Newer writes win even if the earlier worker resumes late. Deleted and archived evidence is immediately excluded by PostgreSQL, including while the graph worker is down.

To repair a document or reset an exhausted claim, resolve the dependency problem and run `psql -v ON_ERROR_STOP=1 -v document_id=<uuid> -f database/reconcile_graph.sql` as the migration owner. It advances the desired revision and resets retry eligibility. After loss of the entire derived store, run initialization to recreate constraints and replay every registered document, including tombstones, using the same enqueue operation in manageable batches. For restoration to an earlier PostgreSQL timeline, start with an empty replacement graph volume and reproject from that authority; a graph with higher revision fences can reject older writes.

Back up PostgreSQL, object versions and model identities according to the [database recovery guide](../database/operations.md). Preserve Neo4j volumes or use an appropriate offline Neo4j dump to shorten rebuild time. Retain legacy knowledge.edges records during cutover for history, reconciliation and archive reads. Legacy service-local OKF packages with string/default tenant IDs have no trustworthy automatic mapping to governed evidence. They stay in their original package store until a reviewed import establishes workspace, occurrence and source lineage. No default-tenant package is made visible to an enterprise workspace.

To suspend graph-assisted retrieval, disable the gateway feature flag. Existing hybrid search continues. Leave synchronization running for a rapid return to service, or stop the private worker and monitor the backlog. Roll forward by replaying outstanding revisions. Keep graph.reviews and its evidence FKs when changing projection infrastructure.
