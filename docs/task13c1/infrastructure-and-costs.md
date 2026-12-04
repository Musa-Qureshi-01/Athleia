# TASK-13C.1: Infrastructure Optimization, Tiers, and Cost Breakdown

## 1. Consolidated Linux VM vs. Fully Managed Infrastructure

| Component | Fully Managed (Task 13B) | Consolidated Linux VM (Task 13C.1) | Decision & Rationale |
| --- | --- | --- | --- |
| **Frontend (`console`)** | Vercel (\$0–\$50/mo) | **Keep Vercel** (or `console` container) | Zero ops overhead, global CDN, preview deployments. |
| **Primary DB (Postgres + pgvector)** | Supabase (\$25–\$150/mo) | **Keep Supabase** | Preserves existing auth/RLS, PITR backups, and pgvector without self-managing Postgres HA. |
| **Auth** | WorkOS B2B/B2C | **Keep WorkOS** | Preserves dual-auth architecture and enterprise SSO/directory sync. |
| **Redis** | Managed Redis (\$15–\$60/mo) | **Self-host on VM** (`redis:7.4.11-alpine`) | Single-container AOF persistence on internal `app` network saves \$15–\$60/mo. |
| **Neo4j** | Neo4j Aura (\$0–\$150/mo) | **Optional self-hosted** (`--profile graph`) | Community `5.26` with 512 MiB heap runs on VM when graph features are enabled; saves \$65–\$150/mo. |
| **LiveKit + Voice Agent** | LiveKit Cloud | **Optional self-hosted** (`--profile voice`) | `compose.linux-vm.yml` runs LiveKit + Voice Agent on-host when voice is enabled. |
| **Observability** | Managed APM/Logs | **Self-hosted** (`compose.observability.yml`) | Prometheus, Tempo, Loki, and Grafana with 7d/5GB retention included on-host. |
| **OpenMetadata** | Dedicated always-on cluster | **Optional & isolated** (`--profile data-intelligence`) | ~5.25 vCPU / ~4.1 GiB footprint; deployed on a separate node only for orgs enabling Data Intelligence. |
| **Kubernetes** | Not used | **Explicitly rejected** | Violates KISS/YAGNI; Docker Compose + `rollout.sh` provides rolling updates & rollback without control-plane overhead. |

---

## 2. Deployment Tier Specifications

### Tier 1: Minimum-Cost Private Beta
*Target: Internal QA, design partners, 500–2,000 registered users (low concurrent load).*
- **Frontend:** Vercel Hobby/Pro (\$0–\$20/mo).
- **Database:** Supabase Free/Pro (\$0–\$25/mo) with `AXIOS_DB_POOL_MAX=8`.
- **Compute:** 1x Linux VM (**4 vCPU, 8 GiB RAM, 80 GiB NVMe SSD, 2–4 TB bandwidth**).
- **Running Services:** `tls-proxy` (Caddy), `edge` (Nginx), `gateway` (2 vCPU / 2 GiB), `redis` (256 MiB).
- **Optional / Off by Default:** Neo4j, LiveKit/Voice, Observability (use lightweight logs or enable Grafana on demand), OpenMetadata disabled.
- **Backups:** Supabase daily snapshots + daily VM volume snapshot (`tar`/restic of `redis-data` and `caddy-data` to S3/R2).

### Tier 2: Recommended Staging (Capacity & Soak Testing)
*Target: Reproducible 40 RPS benchmarks, 30m/2h soaks, and pre-release security/provider validation.*
- **Frontend:** Vercel Preview or on-host `console` container (`2 vCPU / 1 GiB`).
- **Database:** Dedicated Supabase Pro Staging project (\$25/mo, isolated from production) with `AXIOS_DB_POOL_MAX=12`.
- **Compute (SUT):** 1x Linux VM (**8 vCPU, 16 GiB RAM, 160 GiB NVMe SSD, 5 TB bandwidth**).
- **Running Services:** `tls-proxy`, `edge`, `gateway` (scaled `--scale gateway=2` during rollout), `redis`, `prometheus` + `tempo` + `loki` + `grafana`, plus `--profile voice` / `--profile graph` as needed.
- **Separate Load Generator:** 1x ephemeral Linux VM (**2 vCPU, 4 GiB RAM**) running `k6` (`infra/release/capacity.k6.js`) outside the SUT host.
- **Optional Data Intelligence Node:** 1x separate VM (**4–6 vCPU, 8 GiB RAM**) running `infra/compose.data-intelligence.yml --profile data-intelligence` when testing active metadata sync.

### Tier 3: Scalable Production (Targeting 10,000 Registered Users)
*Target: Multi-tenant enterprise beta/GA growth; requires passing Tier 2 40/60/100 RPS gates first.*
- **Frontend:** Vercel Pro (\$20/mo) with custom HTTPS domain.
- **Database:** Supabase Pro/Team with PITR & PgBouncer pooling (\$75–\$150/mo) + Cloudflare R2/AWS S3 private object storage (\$5–\$15/mo).
- **Core App Tier:** 2x Linux VMs or managed LB + 2x app hosts (**8 vCPU, 16 GiB RAM, 160 GiB NVMe** each) running `tls-proxy`, `edge`, `gateway`, `redis` (primary + backup).
- **Worker / Voice / Graph Tier:** 1x dedicated VM (**4–8 vCPU, 16 GiB RAM**) isolating ingestion, LiveKit/voice-agent, and Neo4j from API request latency.
- **Optional Customer Data Intelligence Tier:** 1x isolated VM (**6 vCPU, 8 GiB RAM**) for OpenMetadata + Elasticsearch + OM-Postgres + Adapter.
- **Backups:** Supabase PITR + automated daily encrypted snapshots of `graph-data`, `redis-data`, and observability volumes to S3/R2.

---

## 3. Cost Breakdown: Infrastructure vs. Metered AI/Voice Usage

### A. Fixed Monthly Infrastructure Costs (USD / Month)

| Cost Line Item | Tier 1: Private Beta | Tier 2: Staging | Tier 3: Scalable Prod (10k Users) |
| --- | --- | --- | --- |
| **Linux App/Worker VMs (Hetzner/DO/AWS Lightsail)** | \$20 – \$30 (1x 4vCPU/8GB) | \$40 – \$65 (1x 8vCPU/16GB) | \$120 – \$220 (2x App + 1x Worker) |
| **Separate Load Generator / Optional OM VM** | \$0 (disabled) | \$10 – \$45 (k6 + optional OM) | \$40 – \$80 (optional OM node) |
| **Supabase (PostgreSQL + pgvector + PITR)** | \$0 – \$25 | \$25 (separate staging) | \$75 – \$150 |
| **Vercel (Frontend Console)** | \$0 – \$20 | \$0 – \$20 | \$20 |
| **Private Object Storage (R2 / S3) + Snapshots** | \$2 – \$5 | \$5 | \$10 – \$25 |
| **Total Infrastructure (Excl. AI Usage)** | **\$22 – \$80 / mo** | **\$80 – \$160 / mo** | **\$265 – \$495 / mo** |

### B. Variable Metered AI, Embedding, STT, and TTS Costs (Tracked Separately)

| Provider / Workload | Pricing Model | Budgeting Guidance (Early-Stage) |
| --- | --- | --- |
| **LLM Inference (Gemini / Groq / OpenRouter / Bedrock)** | Per 1M input/output tokens | Budget **\$50–\$250/mo** for beta; enforce per-tenant token quotas and provider spend caps. |
| **Embeddings (Ingestion & Retrieval)** | Per 1M embedded tokens | One-time corpus ingestion + incremental sync; **\$10–\$50/mo** for typical beta corpora. |
| **Deepgram STT (`nova-3`)** | Per audio minute | Metered only when Voice (`--profile voice`) is active; enforce session duration limits. |
| **ElevenLabs TTS (`eleven_flash_v2_5`)** | Per character / credit tier | Separate commercial plan required for production SLA; track cost per voice minute. |
