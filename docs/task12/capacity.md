# Capacity assumptions for 10,000 registrations

These figures are planning inputs. The local preliminary load test covers the edge, readiness and static Console. It does not project authenticated or model-heavy production throughput.

| Input | Initial assumption | Result |
| --- | --- | --- |
| Registrations and active users | 10,000 registered, 20% daily active, 10% of daily users active at peak | 200 concurrent interactive users |
| Request frequency | Six gateway requests per active user per minute | 20 requests per second normally, 40 per second at 2× burst |
| Grounded generation | 10% of 20 requests per second and assumed 3 seconds of model time | Six simultaneous requests. Two gateway replicas with four slots each provide eight per-replica allocations in total |
| Ingestion | Four documents per minute, assumed 30 seconds per parser job | Two active parser slots on average. Start with four across dedicated hosts and observe tail latency |
| Voice | 5% of concurrent users with an active room | Ten concurrent rooms. Provider concurrency, TURN bandwidth and sustained room tests must be verified before enabling this cohort |
| PostgreSQL | Two pools × 12 connections, four Index workers, two graph workers, and 12 for monitors/operators | Forty-two connections accounted for. Start capacity planning around 64 with reserved failover and migration headroom |

Use Little’s Law only for steady averages. WorkOS bursts, expensive CAD, broad document matches, Redis throttles, session pooling, network latency and user concentration inside one tenant all change the result. Include mixed workloads and burst arrival in Task 13. Collect PG wait times and connections, index queue age, cold and warm retrieval latency, provider saturation and successful Voice playout.

Review live query plans before changing vector indexes. Active-generation and RLS filters constrain the actual authorized vector search. Existing retrieval has bounded concurrency, exact identifier lookup and lexical degradation. Measure query plans with realistic document ACLs and small and large tenants before enabling an approximate index. Check Neo4j neighborhoods against attached evidence and replay projection throughput before increasing traversal depth or limits.

For generation cost, measure provider-reported input, output and cached tokens by model and multiply by the approved provider price schedule. Missing usage must be treated as unknown. Estimate preview budgets separately from paid workspace traffic. Per-provider cost and token dashboards remain an instrumentation release blocker.
