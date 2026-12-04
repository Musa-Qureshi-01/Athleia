# TASK-13B: Managed Infrastructure, Topology, and Cost Estimates

This document details the managed infrastructure audit, workload-isolated deployment topology, and estimated monthly costs for dedicated remote staging and production environments.

---

## 1. Managed Data Layer Audit

### PostgreSQL / Supabase
- **Environment Isolation:** Staging must use a dedicated, separate PostgreSQL project/database instance. Production data and migrations must not be shared or modified during staging validation.
- **Runtime Privilege Separation:** Application runtime connections use the restricted `axios_runtime` role (`AXIOS_RUNTIME_DSN`, governed by `RESTRICTED_LOGIN_SQL`) rather than migration/superuser credentials (`AXIOS_MIGRATION_DSN`).
- **Row-Level Security (RLS) & Pooling:** Enforce tenant-scoped RLS policies and cap gateway/service connection pools (`AXIOS_DB_POOL_MAX=12`) behind managed transaction/session pooling to prevent connection exhaustion under sustained 40–100 RPS load.
- **Backups & Restoration:** Enable automated daily snapshots and Point-in-Time Recovery (PITR) on both staging (short retention) and production, with a verified restore drill before production cutover.

### Redis
- **Persistence & Security:** Configure managed Redis with TLS in transit, AUTH enabled (`AXIOS_REDIS_URL`), and AOF/RDB persistence appropriate for session state, rate limiting, and background queues.

### Neo4j
- **Connectivity & Isolation:** Provision a dedicated Neo4j Aura (or managed Neo4j) instance (`AXIOS_NEO4J_*`) with TLS (`neo4j+s://`) and separate staging/production databases.

### Private Object Storage (S3 / Cloudflare R2)
- **Storage Backend:** Transition from local filesystem storage to private object storage (`AXIOS_OBJECT_BACKEND=s3`) with public access blocked, server-side encryption enabled, and scoped IAM/API credentials.

---

## 2. Workload-Isolated Deployment Topology

Based on [`infra/compose.release.yml`](../../infra/compose.release.yml) and Task 14A/14B resource measurements, workloads are separated into four isolation tiers so ingestion spikes, voice media, or OpenMetadata indexing cannot starve the core API path:

| Workload Tier | Service / Component | CPU Allocation | Memory Allocation | Network / Isolation Notes |
| --- | --- | --- | --- | --- |
| **Frontend Edge** | Next.js Console (`console`) | 2 vCPU (or Vercel) | 1 GiB | Existing Vercel architecture preserved where compatible; `AXIOS_CONSOLE_ORIGINS` locked to HTTPS origin. |
| **API Ingress & Edge** | Edge Proxy (`edge`) | 1 vCPU | 128 MiB | TLS termination, `ingress` + internal `app` network, read-only non-root container. |
| **Core API Gateway** | Gateway (`gateway`) | 2 vCPU | 2 GiB | `app` + `egress` network, read-only non-root container, `AXIOS_DB_POOL_MAX=12`. |
| **Data Intelligence (Isolated)** | OpenMetadata Server | 2 vCPU | 1792 MiB | Isolated node/cluster; never co-located with API gateway on constrained hosts. |
| **Data Intelligence (Isolated)** | Elasticsearch (for OM) | 1.5 vCPU | 1536 MiB | Dedicated heap sizing; isolated storage volume. |
| **Data Intelligence (Isolated)** | OpenMetadata Postgres | 1 vCPU | 512 MiB | Dedicated metadata store isolated from core Axios Postgres. |
| **Data Intelligence (Isolated)** | Metadata Adapter | 0.75 vCPU | 256 MiB | Authenticated via `AXIOS_METADATA_SERVICE_URL` and `AXIOS_SERVICE_KEY_METADATA`. |
| **Voice & Worker Tier** | LiveKit / Voice Agent / Ingestion | Dedicated worker pool | Sized per concurrency | Isolated egress and media ports; authenticated via `AXIOS_SERVICE_KEY_VOICE`. |

---

## 3. Hosting Evaluation & Rollback Readiness

- **Frontend:** Maintain existing Vercel hosting for the Next.js console, using environment-scoped `NEXT_PUBLIC_*` variables and preview/staging branch isolation.
- **Backend & Workers:** Deploy containerized services (`infra/compose.release.yml` hardening profile: non-root user, read-only root filesystem, explicit CPU/memory limits) on managed container compute (e.g., AWS ECS/Fargate, Fly.io, or dedicated managed VMs per tier) with zero-downtime rolling/blue-green deploys and automated `/health` checks.
- **Rollback Procedure:** Retain previous immutable container image digests and Vercel deployment IDs; DB migrations remain backward-compatible for N-1 app versions during rollout windows.
- **Approval Gate:** No paid cloud infrastructure is provisioned by this task; provisioning requires explicit budget and architecture sign-off.

---

## 4. Estimated Monthly Infrastructure Costs (Non-Binding Planning Estimates)

| Component | Staging Estimate (USD/mo) | Production Estimate (USD/mo) | Notes |
| --- | --- | --- | --- |
| **Vercel (Frontend Console)** | \$0 – \$20 | \$20 – \$50 | Pro seat/team tier for production custom domains & preview isolation. |
| **Managed PostgreSQL (Supabase / RDS)** | \$25 | \$75 – \$150 | Separate staging project; production includes PITR & higher connection limits. |
| **Managed Redis (TLS + Persistence)** | \$15 | \$30 – \$60 | Single-node staging; HA/replicated tier for production. |
| **Managed Neo4j (Aura)** | \$0 – \$65 | \$65 – \$150 | Free/dev tier only for non-sensitive smoke tests; dedicated Aura Pro for prod. |
| **Private Object Storage (S3 / R2)** | \$5 | \$10 – \$30 | Storage + egress; R2 reduces egress overhead. |
| **Core API + Worker Compute** | \$60 – \$100 | \$150 – \$300 | Gateway, backend microservices, and voice/worker containers. |
| **Isolated OpenMetadata Stack** | \$70 – \$110 | \$120 – \$200 | ~5.25 vCPU / ~4.1 GiB total across OM, ES, OM-PG, and Adapter. |
| **Estimated Total** | **\$175 – \$335 / mo** | **\$470 – \$940 / mo** | Excludes metered external AI/Voice API usage (Deepgram, ElevenLabs, LLM tokens). |
