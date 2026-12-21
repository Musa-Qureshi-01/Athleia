# Knowledge service

The Knowledge service builds a Neo4j projection so that authorized documents can be explored as entities and relationships.

## Project a version

```flow
Projection is asynchronous. Live graph requests start from passages authorized in PostgreSQL.
queue|PostgreSQL|Projection revision
async · claim and snapshot
service|Knowledge service|Graph worker thread
Python · extract entities and relations
module|Projection engine|Facts with source support
Neo4j driver · write projection
store|Neo4j|Derived relationships
```

The worker renews long leases and reports success or failure to PostgreSQL. On reads the gateway selects visible passages, calls the private graph router over HTTP and limits the returned evidence. Hybrid search can continue if expansion fails.

## Enable the graph

Set `AXIOS_GRAPH_DSN` for a login inheriting `axios_graph_worker`. Configure `AXIOS_NEO4J_URI`, `AXIOS_NEO4J_USER` and `AXIOS_NEO4J_PASSWORD` for the service. Match its service key with the gateway. Verify synchronization before setting `AXIOS_GRAPH_ENABLED` on the gateway.

If [Knowledge Explorer](/docs/graph) is empty, confirm the document has live passages, then compare pending and applied revisions. The service also exposes a package subsystem with its own repository. Package import and lifecycle screens alone do not establish access through the scoped gateway.
