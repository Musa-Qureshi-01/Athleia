# Release architecture

```mermaid
flowchart LR
  Browser --> TLS[External TLS ingress]
  TLS --> Edge[Loopback Nginx edge]
  Edge --> Console[Next standalone Console]
  Edge --> API[Axios gateway replicas]
  API --> PG[(PostgreSQL and pgvector)]
  API --> Redis[(Redis admission and leases)]
  API --> Object[(Private object storage)]
  API --> Models[Private inference and Voice APIs]
  API --> Graph[Private Knowledge Service]
  Graph --> Neo4j[(Neo4j projection)]
  Pool[Index workers] --> PG
  Pool --> Object
  Pool --> Parser[Offline parser containers on dedicated hosts]
  Voice[LiveKit agent worker] --> Models
  API --> Obs[Prometheus, Tempo and Loki]
  Obs --> Grafana[Operator Grafana]
```

| Environment | Release inputs |
| --- | --- |
| Development | Existing native process launcher and the local `axios` infrastructure. Loopback LiveKit with Bella voice ID `hpp4J3VqNfWAUOO0d1Us`. |
| Staging | Isolated domain, WorkOS tenants, Postgres, object bucket, Redis, and permitted test accounts. The release Compose file starts the edge, Console and scalable gateway. Observability is an optional second Compose file. |
| Production | Separate credentials, domains and data. Production rejects HTTP Console origins, plaintext Redis, PostgreSQL connections without verified TLS, debug mode, missing private object storage and incomplete WorkOS configuration. Configure a production Voice ID explicitly through the worker secret store. |

The edge exposes one origin for the Console and API. It restricts operator and internal webhook-style paths, overwrites forwarded client identity headers and caps HTTP bodies. Only the edge address on the private Compose network can supply client addresses to Uvicorn. On a managed TLS ingress, configure the edge's real-IP trust for that ingress only. Client credentials must never be forwarded as internal service authorization.

The API is packaged as one process per container. Compose DNS discovers replica addresses and the edge uses those addresses for load distribution. Compose health checks gate initial startup. Give separate stacks on one host non-overlapping `AXIOS_APP_SUBNET` and `AXIOS_APP_DYNAMIC_RANGE` values and a matching `AXIOS_EDGE_PRIVATE_IP`. Compose alone has no cross-host failover or automatic eviction of an unhealthy replica. Use a health-aware external balancer or a replacement procedure before promising availability.

The authoritative queue and fencing are in PostgreSQL. Run index workers on dedicated Linux worker hosts with access to their own Docker daemon, immutable parser image and scoped object/worker credentials. The parser has no network and runs with no capabilities, a read-only filesystem and memory/CPU/PID limits. The API containers never mount that daemon. The graph worker, inference endpoint and LiveKit agent can scale independently. Current operator-triggered connector synchronization remains bounded inside the gateway and hands indexing to the existing durable queue. Dedicated scheduling, hosted media and private service deployment topology still require staging rehearsal.

Compose is appropriate for the first staging release because the current backend is modular, requires no service mesh and has separated data-plane credentials. Reassess orchestration when multiple failure domains, frequent rolling deployments or workload isolation exceed what the operating team can support with this deployment model. [Docker Compose production guidance](https://docs.docker.com/compose/how-tos/production/)
