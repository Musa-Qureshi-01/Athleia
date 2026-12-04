# Controlled comparison and bottlenecks

The original Task 13 result reported **35.15 completed requests/sec** with 59 drops. The Task 13A result reported **26.38 requests/sec** with 254 drops. Those historical runs used different schedules, preceding load, and overlapping build or test activity. They were valid observations of their own runs. Their difference alone does not establish a code-level regression.

The ABBA replay used the immutable local Task 13 and Task 13A gateway images. Before each peak run it cloned the same PostgreSQL snapshot, including 200 signed fixture identities, 120 indexed documents and the same tenant policies. It cleared Redis database zero on the disposable verification instance and recreated both gateway replicas. The same deterministic k6 operation order, 30-second 40 RPS schedule, 12-second deadline, initial 50 VUs and maximum 200 VUs applied to all four arms. Uploads tested durable admission while the parser worker was stopped for parity. The model fixture waited 250 ms. Graph used explicit unavailability, Voice measured readiness, and connectors performed local status reads. No customer identities or live provider calls were involved.

The replay used a Ryzen 7 5800HS host with eight physical cores and 16 logical processors. Docker reported 16 virtual CPUs and 8,009,216,000 bytes of memory. Each gateway was limited to two CPUs, 2 GiB, and a 12-connection PostgreSQL pool. Both versions ran under the same `axios` Compose project with the same release edge and observability containers. Release mounts and service credentials were fixture-only.

| Arm | Image | Completed | Actual req/s | P95 / P99 | Dropped | Unexpected | Admission denials |
| --- | --- | ---: | ---: | --- | ---: | ---: | ---: |
| A1 | Task 13 | 1,161 | 35.87 | 3,499 / 4,302 ms | 38 | 0 | 4 |
| B1 | Task 13A | 1,200 | 39.91 | 438 / 670 ms | 0 | 0 | 0 |
| B2 | Task 13A | 1,200 | 39.90 | 442 / 540 ms | 0 | 0 | 0 |
| A2 | Task 13 | 1,175 | 37.30 | 2,139 / 2,896 ms | 24 | 0 | 0 |

Both Task 13A arms started and completed all 1,200 scheduled requests. Measured throughput includes response drain after the 30-second scheduling window. The historical performance regression did not recur under matched conditions. No application optimization was reverted on the basis of the historical figures.

After regression tests and the image scan, the final verification image passed the same peak profile. k6 scheduled and completed **1,199** requests with **zero dropped iterations, zero unexpected failures and zero admission denials**. That is **39.60 completed RPS** including drain at the configured 40 RPS arrival rate. P50/P95/P99 was **119/527/744 ms**. The 73 expected graph dependency responses were counted separately.

The archived image IDs and resource limits are in the [aggregate run evidence](evidence/capacity.json). The historical code and configuration were taken from those local build artifacts. The workspace contains uncommitted task changes, so a Git revision alone cannot reproduce either archived image.

| Completed operation | Old P95 range | Task 13A P95 range |
| --- | ---: | ---: |
| Hybrid search | 1,814–2,984 ms | 177–271 ms |
| Grounded chat | 3,074–4,460 ms | 560–788 ms |
| Upload acceptance | 2,237–3,600 ms | 259–421 ms |
| Issue list | 1,646–2,777 ms | 129–186 ms |
| Notifications | 1,718–2,888 ms | 200–235 ms |

Chat had the highest P95 across these completed operations, but search made up 40% of scheduled arrivals and shared the same authorization path. Slow issue and notification reads show that inference time alone cannot explain the slowdown.

The original arms allocated up to 78 and 74 VUs even though their maximum was 200. The candidate completed both arms using the initial 50. Drops count operations k6 never started. Per-endpoint metrics can identify slower completed work but cannot directly assign an endpoint to an iteration that never ran. A larger initial allocation is a separate diagnostic and cannot change the acceptance rules for the standard runs. [k6 arrival-rate allocation](https://grafana.com/docs/k6/latest/using-k6/scenarios/concepts/arrival-rate-vu-allocation/)

A fifth run on the old image preallocated all 200 VUs. It still dropped **25** iterations, reached **200 active VUs**, and completed **33.61 RPS** with **6,672 ms P95**. That run confirms that allocating VUs in advance does not resolve the old image's saturation. The larger driver allocation may itself affect host contention, so its latency is not used to rank application images.

## One-module reversions

Each diagnostic image replaced one Task 13A Python module with its Task 13 counterpart while leaving the rest of the image and standard workload in place. These temporary reversions ran only against the disposable fixture.

| Module replaced | Completed | Actual req/s | P95 / P99 | Dropped |
| --- | ---: | ---: | ---: | ---: |
| Authentication and authorization store | 1,187 | 37.14 | 2,446 / 3,950 ms | 12 |
| Gateway ingress authority | 1,197 | 39.62 | 1,627 / 2,260 ms | 3 |

Both reversions produced zero admission denials and zero unexpected responses. The authentication-store reversion had the larger effect. It restored separate checks and SQL round trips for transaction binding, session lookup and workspace authorization. The ingress reversion restored the earlier edge checks, including the credential-bearing request policy lookup. Both results support keeping the Task 13A changes. Each run isolates a module, so these measurements cannot apportion its effect among individual statements or methods.

## Independent dependency timings

From a gateway container on the same route used by the replay, 60 PostgreSQL `SELECT 1` calls measured **1.24 ms P95**, 60 catalog checks **1.26 ms P95**, and 60 Redis `PING` calls **1.38 ms P95**. A direct HTTP call to the deterministic model fixture measured **253.47 ms P95** over 20 requests. These probes exclude route authorization, queueing and retrieval. They show the idle dependency round trip and model fixture cost separately from gateway request latency. [Dependency measurements](evidence/dependencies.json)

Isolating gateway operations at 10 scheduled requests/sec for 15 seconds yielded 149 completions per operation with no unexpected failures or admission denials.

| Operation | P95 |
| --- | ---: |
| Issue list | 84.3 ms |
| Hybrid search | 117.1 ms |
| Grounded chat with deterministic model | 482.7 ms |
| Upload acceptance | 159.4 ms |

The old gateway replicas showed **7.21–11.43 ms P95** event-loop delay, **36.5–47.8 CPU-seconds** per replica and 4–19 CPU throttling periods. The Task 13A replicas showed **1.52–1.99 ms**, **19.3–19.8 CPU-seconds** and 0–3 throttling periods. Peak memory ranged from **110–118 MiB** on the old replicas and **99–114 MiB** on the Task 13A replicas. Gateway cgroup disk reads ranged from 0.6–4.6 MiB and 0–12.8 MiB respectively. These are container-lifetime counters through the post-run sample, including startup and response drain. One old replica missed its capture after shutdown, so the old resource range covers three replicas. The PostgreSQL/Redis probes were measured separately and do not characterize storage under saturation.

The old A1 arm's four denials were two upload-slot `429`s and two retryable inference-slot `503`s. None were monthly quota exhaustion. The 30-minute Prometheus window covering the comparisons saw up to 26 database connection waiters and the configured 12-connection pool size. Recreated replica addresses can be reused, so that cross-run maximum cannot be assigned to an individual arm.

## Sustained validation

The verification build ran **five minutes at 20 scheduled RPS** with the two-slot ingestion worker enabled. All **6,000** iterations completed at **19.98 RPS** including final drain, with **zero drops and zero unexpected failures**. Overall P50/P95/P99 was **94/468/553 ms**. One search hit the configured rate limit (`429`). The graph returned its expected dependency-unavailable response 360 times. Live graph correctness and plan cost are covered separately.

P95 was **172 ms** for hybrid search, **599 ms** for grounded chat with the deterministic model, **267 ms** for upload acceptance and **120 ms** for issue list. The worker recorded **241 accepted index jobs** with no worker errors. At 15-second Prometheus resolution, the largest sampled pending backlog was two jobs and the oldest pending job was **0.85 seconds**. The largest sampled allocation was three in-use database connections per replica, with zero sampled waiters. Each gateway consumed 94 CPU-seconds over its container lifetime and peaked at 102–110 MiB. Event-loop P95 was 1.89–1.90 ms and there was one CPU throttling period across both replicas. Cgroup disk reads were 0.57–6.97 MiB with no cgroup disk writes on the gateways. This test bounds local performance for the measured workload. Sustained 40 RPS, live-provider saturation and memory behavior over hours still require validation.

## Replay

Follow the [Task 13 fixture setup](../task13/capacity.md) with the [verification Compose profile](../../infra/compose.verification.yml). Set `AXIOS_CAPACITY_ROOT` to an ignored local fixture directory before both the `prepare` and `seed` commands. Once the worker has activated all 120 source documents and the verification gateway and worker have stopped, clone the disposable `axios_capacity` database to `capacity_seed` and create the `seed-ready` marker. Set up a `results` subdirectory. The harness resets only the `axios` verification database and Redis instance and records the image IDs it actually starts.

```powershell
./tests/release/compare_capacity.ps1 -FixtureRoot tmp/task13a1 -Arms @(
    'a1=axios-task13-gateway:verify', 'b1=axios-task13a-gateway:perf',
    'b2=axios-task13a-gateway:perf', 'a2=axios-task13-gateway:verify'
)
```

For the allocation sensitivity run, set `AXIOS_CAPACITY_PREALLOCATED_VUS=200` on an old-image arm, then remove the override. To reproduce each one-module reversion, use Task 13 as a named Docker build stage, Task 13A as the final stage, and `COPY --from` just one file onto the identical path. The two paths are `/opt/axios/shared/auth/foundation/store.py` and `/opt/axios/component/app/policy/authority.py`. Run each image with the standard peak profile. The harness records each k6 exit code after resource capture so a failed arm can be compared with subsequent arms.
