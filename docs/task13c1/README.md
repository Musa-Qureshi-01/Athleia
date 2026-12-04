# TASK-13C.1: Cost-Optimized Staging and Deployment Preparation

This directory defines a cost-optimized, Linux-compatible deployment architecture for **Axios** as an early-stage enterprise AI platform. It refines the fully managed Task 13B baseline ([`docs/task13b/`](../task13b/README.md)) by consolidating Redis, optional Neo4j, optional LiveKit, and observability onto hardened Linux VM Docker Compose stacks while preserving **Vercel**, **Supabase**, **WorkOS**, and external AI/voice providers.

---

## 1. Optimization Summary vs. Task 13B

| Aspect | Task 13B (Managed Baseline) | Task 13C.1 (Cost-Optimized Linux VM) |
| --- | --- | --- |
| **Frontend Console** | Vercel (or containerized Next.js) | Preserved on **Vercel** (or `console` container in Compose) |
| **PostgreSQL + pgvector** | Managed Supabase / RDS | Preserved on **Supabase** (separate staging & prod projects) |
| **Redis / Neo4j / LiveKit** | Separate managed SaaS services | **Self-hosted** in Docker Compose on private `app` network |
| **Observability** | Managed or separate stack | **Self-hosted** Prometheus, Tempo, Loki, Grafana (`compose.observability.yml`) |
| **OpenMetadata** | Always-on dedicated cluster | **Independently deployable & optional** (`--profile data-intelligence`) |
| **Orchestration** | Managed containers / VMs | **Hardened Docker Compose** (no Kubernetes; YAGNI/KISS) |
| **Staging Monthly Cost** | \$175 – \$335 / mo | **\$45 – \$95 / mo** (base) / **\$110 – \$165 / mo** (with Voice + OM) |

---

## 2. Deployment Tiers Overview

| Tier | Target Use Case | Monthly Infra Cost (Excl. AI Usage) |
| --- | --- | --- |
| **Tier 1: Private Beta** | Early design partners, low concurrency | **\$25 – \$65 / mo** |
| **Tier 2: Staging (Capacity)** | Remote 40 RPS & 30m/2h soak verification | **\$65 – \$135 / mo** (+ \$10–\$20 load-gen VM) |
| **Tier 3: Scalable Production** | Target 10,000 registered users | **\$240 – \$480 / mo** |

> [!IMPORTANT]
> **Realistic Beta Capacity Estimate:** Local Task 14B benchmarks verified **39.78–39.92 RPS** (`0` drops, `P95 = 416.2–513.6ms`, `loop.p95 = 1.34–1.98ms`) on the core API path. At typical enterprise SaaS concurrency (1–3% active users issuing 1–2 requests/min), a single 4–8 vCPU Tier 1/Tier 2 stack comfortably supports **500–2,000 registered users** in private beta. **10,000-user production readiness is NOT claimed** until remote staging 40 RPS soaks (30m & 2h) and conditional 60/100 RPS tests pass.

---

## 3. Deliverables Index

- **Infrastructure Comparison, Tiers & Cost Breakdown:** [`docs/task13c1/infrastructure-and-costs.md`](./infrastructure-and-costs.md)
- **Linux Docker Compose Topology & Security:** [`docs/task13c1/deployment-topology.md`](./deployment-topology.md)
- **Credentials, Provisioning Runbook & Acceptance Plan:** [`docs/task13c1/provisioning-and-acceptance.md`](./provisioning-and-acceptance.md)
- **Linux VM Compose Overlay:** [`infra/compose.linux-vm.yml`](../../infra/compose.linux-vm.yml)
- **TLS Reverse Proxy Config:** [`infra/release/Caddyfile.example`](../../infra/release/Caddyfile.example)
