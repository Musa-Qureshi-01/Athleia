# Capacity comparison and acceptance limits

Run the before and after sequences with 200 fixture identities, 120 indexed source documents, 20 organizational tenants, two gateway replicas with 12 PostgreSQL connections each, and two independent parser slots. Keep the Task 13 network and hardware constant. Each sequence starts from a fresh database and Redis. Within a sequence, rate windows, generated conversations, tickets and uploads accumulate. The identity issuer and 250 ms model response are deterministic substitutes. The graph service uses its explicit degradation response, Voice calls readiness, and no external provider usage is billed.

| Interactive operation | P95 acceptance budget | P99 investigation threshold |
| --- | ---: | ---: |
| Workspace CRUD, notifications and connector reads | 500 ms | 1 s |
| Hybrid retrieval and authorized graph traversal | 1.5 s | 3 s |
| Grounded chat with the reference model fixture | 5 s | 8 s |
| Document intake to durable acceptance | 1 s | 2 s |
| Voice readiness or room admission | 500 ms | 1 s |

The k6 gate requires zero dropped iterations and less than 1% unexpected or admission denials at the 40 req/s peak. The 12-second client deadline stays fixed for the comparison. Index publication and first playable audio are separate from HTTP budgets. The production targets for index freshness and first voice audio remain tracked in [Task 12 SLOs](../task12/observability.md). Do not use a graph-degraded fixture to accept production graph or media capacity.

## Same-topology replay

Times are milliseconds. Throughput counts completed HTTP requests including the drain period. Expected graph degradation is counted separately by the raw workload. Testing and image builds shared the Docker host in both sequences, with differing overlap. The worse candidate average and stress tails are retained below. These measurements do not establish a stable host-independent ceiling.

| Profile | Image | Req/s | P50 / P95 / P99 | Dropped | Unexpected | Admission denials |
| --- | --- | ---: | --- | ---: | ---: | ---: |
| Average | Original | 19.73 | 274 / 872 / 1,349 | 0 | 0 | 0 |
| Average | Candidate | 19.29 | 1,276 / 3,666 / 5,331 | 8 | 0 | 0 |
| Peak | Original | 23.98 | 5,924 / 8,648 / 10,449 | 327 | 0 | 12 |
| Peak | Candidate | 26.38 | 4,296 / 7,079 / 9,081 | 254 | 0 | 13 |
| Stress | Original | 26.76 | 5,915 / 9,553 / 11,647 | 1,181 | 41 | 63 |
| Stress | Candidate | 30.14 | 4,127 / 10,391 / 11,619 | 1,007 | 36 | 78 |
| Spike | Original | 24.64 | 4,367 / 7,756 / 9,418 | 885 | 0 | 7 |
| Spike | Candidate | 26.94 | 3,622 / 6,998 / 8,662 | 815 | 0 | 10 |
| Three-minute soak | Original | 19.11 | 504 / 5,692 / 8,264 | 99 | 0 | 21 |
| Three-minute soak | Candidate | 19.58 | 247 / 1,598 / 2,656 | 0 | 0 | 21 |

The candidate improved peak P95 and reduced peak drops without clearing the gate. It removed the drops in the short soak. The soak still missed several endpoint latency budgets. These findings preserve both improvement and regression signals for the next tuning pass.

The [machine-readable replay](evidence/capacity-summary.json) includes per-endpoint latency, HTTP status, realm and outcome counts without credentials or document identifiers.

## Direct private-network sensitivity test

Reusing the candidate fixture, the gateways connected to the same PostgreSQL and Redis instances by private Docker addresses instead of crossing the Docker Desktop host forwarding path. At the average target it completed **19.88 req/s**, with **550 ms P95** and zero dropped, unexpected or admission failures. At the peak target it completed **26.33 req/s**, with **8.47 s P95**, **270 dropped iterations**, **33 unexpected 503 responses** and **18 admission denials**. The experiment changed the network route and reused accumulated fixture state. It demonstrates that the host-forwarding path was insufficient to explain the peak failure.

Run the staged 15-minute, 30-minute and two-hour soaks only after the short peak and recovery checks pass. Longer runs need an account rotation sized for the existing personal allowance of 50 eligible operations per eight-hour window and tenant rate policies. The 200-account replay is suitable for the short comparison. A longer test with the same small account set will conflate intended quota denials with service saturation. Keep separate real provider runs on approved accounts and record provider throttling, quality and cost there.

The 15-minute, 30-minute and two-hour profiles were not started because both peak comparisons failed. No actual external provider load was generated.
