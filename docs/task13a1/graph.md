# Neo4j diagnosis

The previous run logged a generic 503 at the gateway's graph boundary. Its exact transport or database error is unavailable. A fresh focused Phase 13A.1 run of the legacy projection and review regression passed before the query change. A separate attempt against the initial internal-only verification bridge failed at Bolt connection establishment. Published loopback ports now use a dedicated bridge reachable by Docker Desktop. That new connection error does not establish the cause of the earlier 503s.

Gateway and graph-service diagnostics now record the transport exception class and upstream status or Neo4j error code. They omit payloads, endpoints, tenant IDs and credentials. The prior HTTP and Bolt query deadlines were kept. Graphify extraction, canonical asset links, allowed traversal depth and PostgreSQL authorization remain in place.

Cypher `PROFILE` over 1,200 fixture facts in one evidence chunk showed that the original focused review query scanned the scope and chunk index. A direct rewrite that left the optimizer free to start at the evidence window performed worse. The chosen query resolves the existing unique fact key in a one-row subquery before evaluating scope, fact ID, allowed chunks, all proofs, subject and object.

| Measured plan | Logical database hits | P50 / P95 |
| --- | ---: | --- |
| Existing focused review query | 2,413 | 8.11 / 8.91 ms |
| Exact fact subquery | 19 | 7.53 / 9.61 ms |

The logical work dropped by more than 99% in this fixture. The tail latency did not improve consistently. The ordinary graph window still uses its prior query and limits. The regression test checks the unique-index seek, a bounded database-hit count, missing proof, and tenant partitioning. [Measured execution plans](evidence/neo4j-plan.json) · [Neo4j index and execution-plan guidance](https://neo4j.com/docs/cypher-manual/current/indexes/performance-indexes/using-indexes/)
