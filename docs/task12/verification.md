# Task 12 verification

Local runs used disposable PostgreSQL 18 with pgvector, Redis, Neo4j and a release Compose project bound to loopback. The established Docker LiveKit stack was used for the Voice configuration check. No public deployment, production migration or customer-data test was performed.

| Check | Observed result |
| --- | --- |
| Foundation and gateway regression | **62 passed, 5 skipped** on the patched dependency set. The signed WorkOS JWT/Redis test and Neo4j ACL tests ran against live disposable dependencies. The gateway and WorkOS subset passed **9 tests** again after the readiness change. The default skips were database and knowledge workloads, the offline retrieval corpus, the parser Docker evaluation and browser capture. |
| Offline retrieval | The opt-in pinned MiniLM corpus evaluation passed separately in 116.50 seconds. That duration is total test time, including fixture setup. |
| Parser corpus | The Docker parser evaluation passed separately in 75.56 seconds across 12 text, Office, PDF and image fixtures, including scanned documents. Browser capture remains outside this run. |
| Domain services | Reasoning **14 passed**, Compliance **7 passed**, and Maintenance **6 passed** under separate service import roots. Reasoning tests now supply authenticated source evidence and verify the active private service contract. Maintenance ran inside an isolated Linux container. |
| PostgreSQL workload | Both opt-in workloads passed. With 8,000 versions across eight tenants, the existing indexed recent-conversations query measured **2.47 ms P95** and the live-evidence query **2.55 ms P95** across 41 warm samples each. The separate knowledge fixture measured **187.84 ms median** hybrid retrieval across nine samples and accepted 32 concurrent same-document revisions in **246.57 ms** with eight clients. This is local fixture evidence. |
| Console verification | TypeScript checks and the standalone Docker build passed. `npm audit` reported zero vulnerabilities against the dependency lock. |
| Release ingress | Two gateway replicas became healthy. `/` and `/healthz` returned 200, unsigned `/api/v1/auth/context` returned 401, and the private metrics and MCP dispatch routes returned 404 through the edge. The gateway and Console ran with non-root users, read-only container roots and 2 GiB and 1 GiB memory limits respectively. |
| Telemetry | Prometheus discovered two active gateway targets in `up` state. Grafana reported a healthy database. A staged query returned 10 gateway traces from Tempo and 15 gateway log entries from Loki. These counts confirm export and storage during the run. |
| Dependency loss and restart | In an initial PostgreSQL pause, the readiness caller timed out without a response. An asynchronous deadline and single in-flight probe fixed the failure mode. Repeating the drill returned **200 → 503 → 200** for both PostgreSQL and Redis. The 503 responses arrived in **2.01 s** and **1.03 s** respectively. A restarted gateway replica recovered to healthy and edge readiness returned 200. The drill did not measure rolling update availability. |
| Schema and logical restore | The runner applied 21 migrations to an empty fixture. Replaying the same files applied zero changes. A custom-format dump restored to an isolated database with **21 ledger entries** and **34 RLS policies** across knowledge, issues and notification schemas. WAL replay and object recovery require a dedicated rehearsal. |
| Promotion and rollback | A network-disabled fixture verified digest validation, successful promotion control flow and invocation of the previous release after a simulated candidate readiness failure. Registry-backed rollback and zero-downtime rollout remain open. |
| Python runtime audit | `pip-audit` found no known advisories in the gateway image's installed Python package versions. |
| Voice | The running agent reported the configured Bella voice ID match, and the protected loopback Voice status returned 200. The previous browser media, provider synthesis, isolation and interruption evidence remains in [Task 11 verification](../task11/verification.md). |
| External providers | Both WorkOS realm discovery endpoints returned 200. Full staging login and callbacks remain open. GitHub, Google Drive and SMTP had incomplete local provider configuration, so live integration and approved email delivery remain open. |

## Preliminary k6 run

The staged Console and readiness probe shared a 10 requests/sec workload for 20 seconds. The final run completed **200 successful requests** with zero failures or dropped iterations, **38.93 ms P95** and **30.74 ms median**. Readiness exercised PostgreSQL and Redis. These timings cover loopback edge smoke traffic. The [capacity model](capacity.md) specifies the authenticated, mixed-workload and failure scenarios for Task 13.

## Container scans

Trivy reported package/advisory matches in the final images. Each affected installed package counts separately, so totals can include the same advisory on related packages.

| Image | High | Critical | Findings with a reported fix |
| --- | ---: | ---: | ---: |
| Gateway | 53 | 0 | 0 |
| Console | 50 | 0 | 0 |
| Voice | 53 | 0 | 0 |

The remaining findings were in Debian Trixie base packages. Applying package updates resolved the findings with available fixes. Removing npm and Corepack eliminated the Node-distribution package findings, and switching the Console base from Bookworm to Trixie cleared the previous critical `zlib1g` match. The high-severity image gate remains open. Local checks exercised parts of the hosted workflow. GitHub Actions execution, artifact signing and full production verification remain open.
