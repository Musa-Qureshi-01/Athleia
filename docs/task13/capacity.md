# Authenticated capacity report

The launch model assumes **10,000 registrations**, 2,000 daily active users, 200 peak concurrent interactive users and six requests per active user per minute. That yields 20 normal requests/sec and a 40 requests/sec peak target. The model assumes 10 concurrent audio rooms at peak and a starting ceiling of four active parser slots. These are planning assumptions, separate from the measured saturation point.

The fixture enrolled 100 personal principals and 100 organizational principals across 20 organizations. It generated short-lived signed JWTs, then used the deployed edge, gateway authorization, restricted PostgreSQL roles, Redis quotas, durable queues and an index worker with private local object storage. The fixture substituted the identity issuer trust and the inference provider. A 250 ms provider response supplied deterministic wording. The benchmark checked real retrieval and citations. It included 120 indexed tenant sources. All input was synthetic.

The mix nominally used 40% hybrid search, 10% grounded chat, 4% upload, 6% graph, 5% integration reads, 14% issue operations, 15% notification reads, 4% Voice readiness, and 2% foreign-tenant probes. Readiness checks did not issue media tokens in the workload. Graph requests exercised the gateway’s authorized degradation path with Neo4j disabled for this run. Integration requests used status/list APIs without external OAuth. Upload latency measured acceptance, while the queue and worker metrics measured asynchronous progress. Windows Docker Desktop hosted both gateway replicas and the data services. This does not model a multi-host managed environment.

The prior public ingress window, shared by credential-bearing traffic from one IP, limited that traffic to two requests/sec on average and rejected fixture ingestion during setup. The Task 13 additive migration defines a separate 3,600-per-minute IP pre-authentication window for credential-bearing requests. Missing credentials and public/auth routes retain the lower existing windows. Signing, realm checks, tenant policy, per-principal admission and usage quotas still apply. Treat reverse proxy client-IP trust as part of the admission control.

## Measured runs

Latency includes responses classified as expected denial or dependency degradation. `Unexpected` counts workload assertion failures outside those two categories. A dropped iteration never started, so it is not part of the request latency or failure denominator. Throughput is completed HTTP requests per elapsed test second, including grace-period drain. Durations and arrival profiles are defined in the [k6 workload](../../infra/release/capacity.k6.js).

The [machine-readable summary](evidence/capacity-summary.json) includes per-operation latency for each profile. The harness now applies separate acceptance targets for interactive API calls, graph, ingestion and chat. The original measurements predate those tighter per-operation thresholds.

| Profile | Requests | Actual req/s | P50 / P95 / P99 | Admission denied | Unexpected | Graph unavailable | Dropped |
| --- | ---: | ---: | --- | ---: | ---: | ---: | ---: |
| Baseline, 3/s | 90 | 2.98 | 185 / 633 / 873 ms | 0 | 0 | 5 | 0 |
| Average, 20/s | 600 | 19.78 | 120 / 701 / 1,919 ms | 0 | 0 | 35 | 0 |
| Peak, 40/s | 1,140 | 35.15 | 1,717 / 3,423 / 4,312 ms | 70 | 0 | 59 | 59 |
| Stress, up to 80/s | 1,692 | 27.67 | 3,656 / 10,997 / 11,998 ms | 62 | 33 | 102 | 1,108 |
| Spike, up to 100/s | 921 | 27.36 | 4,149 / 6,643 / 7,977 ms | 7 | 0 | 57 | 818 |
| Short soak, 20/s for 3 min | 3,328 | 17.52 | 1,182 / 12,013 / 12,097 ms | 52 | 1,374 | 131 | 272 |

Peak exceeded the 1% admission-denial budget and dropped work. Stress also exceeded the unexpected-failure budget. The spike intentionally allowed drops to expose saturation behavior. Its diagnostic exit status is not a capacity pass. The short soak encountered widespread request timeouts at approximately the 12-second client deadline. The profiles ran on one Docker host with accumulating fixture data and rate windows, so they report a continuous local exercise. Later profiles are not independent trials.

Prometheus sampled a maximum of **27 database pool waiters** and a **12-connection** per-replica pool size. It sampled the oldest pending ingestion job at **1.59 s** maximum during the queried interval. After the run, 415 ingestion jobs were successful and no pending jobs were reported. Post-phase snapshots put gateway memory around **85–141 MiB per replica**. Those snapshots do not measure peak CPU or memory. Profile connection wait, tenant quotas and provider admission under managed load before tuning pools or adding replicas. Rerun sustained peak and an hours-long soak using live authorized dependencies and independently load the media plane.

A separate recovery run at three requests/sec after the Redis restart completed 89 requests with no drops or unexpected workload failures and 540 ms P95. It used the tightened per-operation thresholds and kept graph degradation visible. This verifies recovery at light load.

The standalone LiveKit drill opened ten simultaneous private rooms and connected two participants in each. All ten received synthetic microphone frames. Median paired join was **1,390 ms**, and median first remote frame after paired join was **1,590 ms**. The respective maxima were **1,495 ms** and **1,918 ms**. This measured local transport and room separation. It did not use STT, reasoning or TTS providers.

## Repeat on approved staging

Prepare a private JSON array of preverified disposable users with `realm`, `token`, `tenant`, `document` and `owner` fields. Each `document` must be an indexed source visible to the given user. Keep distinct tenant sources and supply organizational owners for connector discovery. Pass the file by read-only mount or through `AXIOS_CAPACITY_ACTORS`, never as CLI text. Set `AXIOS_LOAD_ORIGIN` and `AXIOS_LOAD_APPROVED_ORIGIN` to the same approved HTTPS staging origin. Run `k6 run infra/release/capacity.k6.js` once for each `AXIOS_CAPACITY_PROFILE`. Do not set `AXIOS_GRAPH_DEGRADATION` for acceptance. Set `AXIOS_CAPACITY_RTC=1` for room admission and `AXIOS_SOAK_DURATION=2h` for a sustained run. Run the independent media test against the approved LiveKit deployment to measure media concurrency.

For a replay of the local fixture, migrate the disposable loopback PostgreSQL database `axios_capacity` on port `56423` and enable a disposable Redis on `56422`. Place the migration DSN in ignored `tmp/task13/admin-dsn`, run `python tests/release/capacity_fixture.py prepare`, and start the [test overlay](../../tests/release/compose.capacity.yml) with Nginx bound at `58081`. Start the existing index worker using the generated restricted worker DSN before running `python tests/release/capacity_fixture.py seed`. Mount only `actors.json` and a separate writable summary directory into k6. The test issuer must never be enabled on an externally reachable system.
