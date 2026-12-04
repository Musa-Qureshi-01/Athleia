# Observability and service objectives

Prometheus discovers individual gateway replicas through Compose DNS and uses a file-mounted operator credential to scrape their private endpoints. It records HTTP latency and outcomes by bounded operation and status labels, the psycopg pool and the optional restricted index monitor. Grafana provisions dashboard and data source definitions for Prometheus, Tempo and Loki. No observability service publishes an internet-facing port.

The gateway emits sampled OpenTelemetry spans and propagates W3C context across selected internal calls. Retrieval spans nest beneath gateway traces. Index workers create their own spans because queue records do not yet persist propagation context. JSON gateway logs can export to Loki using OTLP. Trace and log storage use short local retention for staging. Production needs volume monitoring and a restricted archival destination. Keep exported spans free of prompts, answers, credentials, raw paths, principal IDs and tenant IDs. [OpenTelemetry propagation](https://opentelemetry.io/docs/languages/python/propagation/) · [Prometheus configuration](https://prometheus.io/docs/prometheus/latest/configuration/configuration/) · [Loki OTLP ingestion](https://grafana.com/docs/loki/latest/send-data/otel/)

| Signal | Proposed launch SLO | Alert or measured criterion |
| --- | --- | --- |
| Eligible API calls | 99.9% monthly non-5xx responses, excluding health checks | 5xx above 1% for 10 minutes |
| Principal operations | P95 under 500 ms at declared target traffic | P95 above 500 ms for 10 minutes |
| Ingestion freshness | Oldest pending job below 15 minutes during normal demand | Backlog above 15 minutes for 10 minutes |
| Observer availability | At least one gateway replica scraped | No scrape for 2 minutes |
| Voice | P95 first audio under 2 seconds with validated providers and media region | Track a controlled spoken-turn probe in staging. Task 11 fixtures supply a starting reference |
| Retrieval quality | Hold Recall@K and NDCG at the agreed corpus baseline | Run pinned offline evaluations on each embedding or reranker release |

Grafana dashboards cover request rate, status, latency and reachable replicas. Queue and pool data are available for panel queries. Alerts evaluate in Prometheus. Sampled Assistant inference spans record input and output tokens when the provider reports them. The Voice agent logs aggregate transcription and synthesis duration and time to first provider audio. These measurements are distinct from browser playout. Production paging, cache hit rates, provider error dashboards outside the instrumented gateway, token costs, and consistent cross-workload Voice and inference measurements remain release work.
