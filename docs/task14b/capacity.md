# Controlled capacity and endpoint profiling

The matched replay ran the Task 14A gateway image, the 200 signed accounts, and one independently verified indexed document per tenant. Each measured arm restored the same PostgreSQL seed and reset disposable Redis counters. Two gateway replicas used two CPUs, 2 GiB and twelve connections each. The driver kept the Task 14A endpoint mix, quotas, 50 preallocated virtual users, 200 maximum and a 30-second measurement window. Each arm ran a 15-second signed notification warm-up. The peak order was disabled, active synchronization, active synchronization repeat, then disabled repeat. The acceptance check requires zero unexpected failures in addition to the existing zero-drop and latency gates.

The first diagnostic exposed a capacity-fixture defect. The seed script was counting 120 documents whose lifecycle was active, even though only 117 had a completed active index generation. The disabled diagnostic returned HTTP 200 on two search and one chat request but missed the evidence assertions. The corrected seed condition now waits for an indexed active version and a chunk in the active generation. The three pending jobs completed on the same disposable snapshot, and the next disabled 20 RPS run had zero unexpected outcomes. The incomplete run is excluded from the 40 RPS comparison.

## Task 14A latency misses

| Operation | Endpoint | P95 budget |
| --- | --- | ---: |
| Integration status | GET /api/v1/integrations/connections | 500 ms |
| Cross-tenant document denial | GET /api/v1/ingest/documents/{document} | 500 ms |
| Issue list | GET /api/v1/issues?limit=10 | 500 ms |
| Issue creation | POST /api/v1/issues | 500 ms |
| Notification inbox | GET /api/v1/notifications?limit=10 | 500 ms |
| Upload admission | POST /api/v1/ingest/documents/upload | 1,000 ms |
| Voice readiness | GET /api/v1/voice/rtc/status | 500 ms |

All seven routes share signed ingress, session verification and fresh scope authorization. Integration status, isolation, issues, notifications and upload also open scoped business transactions. Multipart upload opens distinct begin and completion transactions. Notification listing and unread counts share a scoped transaction. Voice readiness uses the voice-side health endpoint if the private voice key is configured. The load fixture measures the unconfigured voice readiness branch. Ordinary hybrid search, chat and Voice do not require the metadata adapter.

## Matched baseline replays

| Scenario | Actual RPS | P95 / P99 | Drops | Unexpected | Gate |
| --- | ---: | ---: | ---: | ---: | --- |
| Disabled, 20 RPS target | 19.94 | 405 / 580 ms | 0 | 0 | Passed |
| Disabled, 40 RPS target | 39.84 | 612 / 914 ms | 0 | 0 | Notifications P95 503 ms |
| Active sync, 20 RPS target | 19.89 | 435 / 531 ms | 0 | 0 | Passed |
| Active sync, 40 RPS target | 39.19 | 1,153 / 1,872 ms | 6 | 0 | Seven endpoint budgets and drops |
| Active sync, 40 RPS repeat | 39.75 | 522 / 742 ms | 0 | 0 | Passed |
| Disabled, 40 RPS repeat | 39.89 | 644 / 1,141 ms | 0 | 0 | Four endpoint budgets |

Both disabled 40 RPS repeats had zero drops, while one active synchronization run dropped six. This reverses the one-off Task 14A observation. Task 14A's disabled failure also reported 18–23 CPU throttling periods per replica and 23–29 ms P95 event-loop delay. The new disabled 40 RPS samples reported 0–3 throttling periods and roughly 2–4 ms loop P95. These observations support run-to-run sensitivity on the shared Docker host. They do not isolate an OpenMetadata effect or a single cause of scheduler stalls. [Raw operation distributions and cgroup counters](capacity-results.json)

Tempo sampled two database transaction spans on most successful shared-principal reads and issue writes. Multipart upload showed three. Shared-principal request traces aggregate integration, issue and notification reads under one policy label. Their sampled workspace authorization P95 was 353 ms in active-40 and 73 ms in the repeat. Summed database transaction time for the same sample was 725 ms versus 216 ms. Pool scrapes sampled up to 7–8 in-use connections and no waiters during those runs. Transaction spans include client waits and do not measure database execution time specifically. The samples do not establish pool exhaustion. [Tempo and Prometheus samples](profiling-evidence.json)

The workspace context looked up the email, bound the tenant and read the workspace in separate round trips after live session and membership checks. The change pipelines the same statements in that order inside the existing transaction. Permissions, application entitlements and RLS remain live. A paired ABBA microbenchmark verified identical contexts for 23 disposable identities and measured 200 calls per variant. P50 fell from 8.07 to 6.48 ms and P95 from 13.33 to 7.92 ms. This measures the isolated context function. It does not claim a proportional improvement across complete requests.

## Authorization change at the HTTP boundary

The updated build passed both disabled-mode trials with zero drops and zero unexpected outcomes. It completed 600 requests at 19.94 RPS (390/458 ms P95/P99) and 1,200 requests at 39.88 RPS (440/545 ms P95/P99). Each disabled baseline trial missed at least one latency budget.

| Operation | Disabled 40 P95 before, first / repeat | Updated disabled 40 P95 |
| --- | ---: | ---: |
| Integration status | 397 / 515 ms | 114 ms |
| Cross-tenant denial | 315 / 422 ms | 89 ms |
| Issue creation | 462 / 546 ms | 106 ms |
| Issue list | 448 / 507 ms | 103 ms |
| Notification inbox | 503 / 560 ms | 192 ms |
| Upload admission | 835 / 854 ms | 218 ms |
| Voice readiness | 331 / 214 ms | 67 ms |

The renewed test identities preserved their tenants, permissions, seeded files and quotas. The optimized active-sync repeat remains pending because Docker Desktop stopped starting even a disposable network-free container or executing a PostgreSQL readiness command. The WSL runtime probe also timed out. The earlier 20 and 40 RPS data and SQL microbenchmark remain valid as recorded. The long soaks and the 60/100 RPS steps remain gated on repeatable optimized short runs.

The production limits and scheduler still bound the optional stack. The profile caps OpenMetadata at 2 CPUs and 1,792 MiB, Elasticsearch at 1.5 CPUs and 1,536 MiB, its PostgreSQL at 1 CPU and 512 MiB, and the adapter at 0.75 CPUs and 256 MiB. The separately capped synchronization worker processes approved recipes serially with per-job deadlines. The existing native PostgreSQL, ClickHouse and credential-masked quality evidence remains linked below. [Task 14 verification](../task14/verification.md) · [Task 14A native quality evidence](../task14a/platform.md)

## Post-reboot contention root cause and isolated 40 RPS matrix

The initial post-reboot 40 RPS runs (`reboot-disabled-40`: `31.33 RPS`, `128` drops, `5,600.5 ms` P95; `reboot-idle-40`: `32.62 RPS`, `117` drops, `4,756.5 ms` P95; `reboot-active-40`: `27.29 RPS`, `209` drops, `30` unexpected `503`s, `7,730.3 ms` P95) suffered from severe host and WSL2 resource contention:

- **Host CPU/memory contention:** A background `run_services.py` process on Windows was crash-looping on port `8000` (`ModuleNotFoundError: prometheus_client` under the global Python interpreter), leaving `561 MiB` of free Windows RAM.
- **WSL2 VM saturation:** 23 containers ran simultaneously inside the `7.46 GiB` WSL2 VM (including two Neo4j instances at `1.53 GiB` combined and `axios-neo4j-1` spiking to `217%` CPU, plus `axios-om-fixture-clickhouse-1` at `515–532 MiB` / `15–60%` CPU), leaving `2.0 GiB` `MemAvailable` and causing WSL2 PSI memory/CPU/IO stalls, gateway `system_usec` spikes (`18.8–24.1 s`), block reads (`1.4–26.1 MB`), and event-loop P95 stalls (`44.7–157.9 ms`).
- **Invalidated earlier active-sync runs:** The first isolated `reboot-active-40` / `reboot-active-repeat-40` runs were rejected because PowerShell 5.1 stripped inner quotes on the sync container command (`Syntax error: end of file unexpected`) and the earlier OpenMetadata ingestion JWT had expired (`Expired token!`).

After terminating the crash-looping host process, temporarily stopping idle non-benchmark containers (restoring WSL2 `MemAvailable` to `6.11 GiB`), fixing PowerShell 5.1 quoting/UTF-8 handling in [compare_capacity.ps1](../../tests/release/compare_capacity.ps1), and renewing the OpenMetadata ingestion JWT, all six isolated 40 RPS arms passed with concurrent PostgreSQL ingestion verified (`Processed records: 4` and `5`, `Errors: 0`, overlapping `window.json` timestamps):

| Isolated arm | Throughput | Drops | Unexpected | P50 / P95 / P99 | Gateway loop P95 | Gateway CPU (R1/R2) | Gateway Mem (R1/R2) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `reboot-disabled-40` | 39.87 RPS | 0 | 0 | 82.6 / 434.1 / 591.2 ms | 1.97 / 1.74 ms | 20.5 / 20.8 s | 99 / 100 MiB |
| `reboot-disabled-repeat-40` | 39.88 RPS | 0 | 0 | 76.6 / 426.2 / 496.2 ms | 1.50 / 1.61 ms | 20.3 / 18.2 s | 100 / 98 MiB |
| `reboot-idle-40` | 39.89 RPS | 0 | 0 | 76.1 / 421.5 / 464.7 ms | 1.54 / 1.34 ms | 18.1 / 18.4 s | 99 / 98 MiB |
| `reboot-idle-repeat-40` | 39.92 RPS | 0 | 0 | 83.0 / 435.0 / 521.6 ms | 1.53 / 1.60 ms | 19.8 / 20.8 s | 98 / 99 MiB |
| `reboot-active-40` (renewed JWT) | 39.78 RPS | 0 | 0 | 112.0 / 513.6 / 744.5 ms | 1.93 / 1.98 ms | 24.6 / 26.8 s | 101 / 103 MiB |
| `reboot-active-repeat-40` (renewed JWT) | 39.82 RPS | 0 | 0 | 74.5 / 416.2 / 450.1 ms | 1.48 / 1.50 ms | 18.3 / 17.8 s | 98 / 98 MiB |

[compare_capacity.ps1](../../tests/release/compare_capacity.ps1) now enforces preflight WSL2 `MemAvailable` (`>= 1953 MiB`) and Windows `FreePhysicalMemory` (`>= 390 MiB`) checks, warns on port `8000` listeners, and rejects any active-sync run where the metadata worker exits prematurely or logs `Expired token!` / `Syntax error:`. Extended `30m` and `2h` soaks and `60`/`100 RPS` escalation remain pending an isolated soak window.
