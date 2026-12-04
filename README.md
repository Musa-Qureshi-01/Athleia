<div align="center">
  <img src="client/public/axios-mark.png" alt="Axios Logo" width="140" />
  <h1>Axios AI</h1>
  <p><strong>Intelligent Layer for Industrial Operation and Organizational Knowledge</strong></p>
  <p>
    <a href="https://axiosia.xzy">Website</a> •
    <a href="https://main.d3eih13i37l72p.amplifyapp.com/">Live Demo</a> •
    <a href="#presentation-deck">Presentation Deck</a> •
    <a href="#platform-services">Services</a> •
    <a href="#openmetadata--data-intelligence">OpenMetadata</a> •
    <a href="#api-gateway--production-engineering">Gateway & Production</a> •
    <a href="#tools-platforms--tech-stack">Tech Stack</a>
  </p>
</div>

---

## What is Axios?

**Axios** is an enterprise AI and operational intelligence platform that unifies engineering documentation, P&ID schematics, SOPs, maintenance logs, compliance standards, and live plant telemetry into a single, verifiable workspace. Designed for industrial operations and knowledge-intensive organizations, Axios pairs **citation-grounded AI reasoning** with **multi-tenant governance, real-time voice assistance, and asset graph intelligence**.

---

## Presentation Deck

> **Pitch Deck Overview (9 Slides):** *"Turning scattered enterprise knowledge into connected intelligence."*

- **Website:** [https://axiosia.xzy](https://axiosia.xzy)
- **Live Platform Demo:** [Launch Axios.ai Demo](https://main.d3eih13i37l72p.amplifyapp.com/)

<details>
<summary><strong>Interactive Slide-by-Slide Deck Preview (Slides 01–09 — Click to Expand)</strong></summary>

| Slide | Section | Summary |
| --- | --- | --- |
| **01** | **Axios AI — Industrial Knowledge Intelligence** | Unifies engineering drawings, SOPs, maintenance records, inspection reports, OEM manuals, compliance records, spreadsheets, and operational history into one connected knowledge layer. |
| **02** | **The Problem** | *The information exists. The context doesn't.* Engineers and operators reconstruct context manually across separate systems, owners, and formats every time. |
| **03** | **The Cost** | **~20%** of knowledge workers' time is spent searching/gathering information across **7–12** disconnected document systems; data foundations come before AI value. |
| **04** | **Why Search Fails** | Generic search finds documents mentioning *"Pump P-101"*. Axios connects **P-101** → Maintenance history → Previous failures → Related procedures → Inspection records → OEM docs → Operating context. |
| **05** | **The Approach** | **01 Ingest → 02 Understand → 03 Connect → 04 Retrieve & Reason → 05 Act** — *"The graph gives the AI context before it gives an answer."* |
| **06** | **The Product** | One shared knowledge layer powering Document Intelligence, AI Copilot, Smart Search, Knowledge Graph, Maintenance Intelligence, Compliance & Safety, Lessons Learned, and RBAC. |
| **07** | **What It Changes** | *The goal is not better search. It's less search.* Faster investigation for engineers, root-cause context for maintenance teams, and identified gaps for compliance & safety. |
| **08** | **Validation & Recognition** | **2** companies testing & **6** individual testers; **The Startup Shutdown** (Winner), **BuildX '26 × IIT Kharagpur** (Grand Finalist), **ET AI Hackathon 2.0** (Finalist), **Telegraph Hackathon** (Finalist). |
| **09** | **Closing** | *"From scattered information to connected intelligence."* — **Musa Qureshi**, Creator & Owner. |

</details>

---

## How It Works & User Experience

1. **Dual-Realm Access (`Evaluation` & `Organizational`):**
   - **Personal / Evaluation:** Lets evaluators explore sample workspaces with metered query allowances and isolated browser-tab state.
   - **Organizational (B2B):** WorkOS-powered SSO, organization invitations, multi-tenant workspace switching, and strict RBAC (`OWNER`, `ADMIN`, `MEMBER`, `VIEWER`).
2. **Desktop-Only Security Policy:**
   - Public marketing and login pages are viewable on mobile, while authentication and `/workspace/*` are restricted to **desktop browsers**—enforced across frontend capability signals (`User-Agent`, Client Hints, pointer/hover/touch checks) and backend Gateway middleware.
3. **End-to-End Intelligence Pipeline:**
   - **Ingest:** Documents, schematics, and spreadsheets are parsed, OCR-processed, and structurally chunked into versioned passages.
   - **Index & Link:** Chunks are embedded into `pgvector`, indexed for sparse lexical search, and projected into a Neo4j asset graph.
   - **Reason & Act:** Engineers query via text or real-time voice; every answer is cross-checked for grounding/faithfulness with clickable source citations and feeds into Compliance, Maintenance, Telemetry, and Issue workflows.

---

## Platform Services

| Service / Module | Role | Core Capabilities |
| --- | --- | --- |
| **API Gateway** (`gateway/`, `:8000`) | Central Ingress & Policy | Positive method/path `Authority` inventory, rate limiting, circuit breakers, round-robin balancing, Prometheus metrics. |
| **Auth & Tenancy** (`shared/auth`, `:8008`) | Identity & RBAC | WorkOS B2B/B2C OAuth + password/email verification, desktop-only policy, organization & membership management. |
| **Workforce Assistant** (`assistant-service`, `:8010`) | Conversational Copilot | Multi-provider LLM routing (Gemini, Groq, OpenRouter, Bedrock), conversation history, grounded chat. |
| **Semantic Retrieval** (`retrievel-service`, `:8001`) | Hybrid Search | Dense (`pgvector`) + Sparse (FTS/BM25) + Exact search with Reciprocal Rank Fusion (RRF) & autocomplete. |
| **Grounded Reasoning** (`reasoning-service`, `:8002`) | Verification Engine | Citation extraction, grounding/faithfulness scoring, anti-hallucination verification. |
| **Document Ingestion** (`Ingestion-service`, `:8003`) | Parsing Pipeline | Multi-format extraction (PDF, P&ID/CAD, DOCX, XLSX, PPTX, images), structural chunking, S3/R2 storage. |
| **Knowledge & Graph** (`knowledge-service`, `:8005`) | Asset Intelligence | Versioned document catalog, reviewed asset UUIDs, Neo4j graph projection & community analysis. |
| **Maintenance & Telemetry** (`maintenance-service`, `:8007`) | Plant Reliability | Equipment registry, failure events, MTBF assessments, sensor telemetry channel observations. |
| **Compliance & Issues** (`compliance-service`, `workspace_services`) | Governance & Cases | Regulatory requirement tracking, audit reports, operational issue tickets & notifications. |
| **Real-Time Voice** (`voice-service`) | Voice Copilot | LiveKit WebRTC rooms, Deepgram (`nova-3`) STT, ElevenLabs (`eleven_flash_v2_5`) TTS. |
| **Data Intelligence** (`data-intelligence-service`) | Metadata Catalog *(Optional)* | Independently deployable OpenMetadata + Elasticsearch integration for catalog lineage & natural-language Q&A. |
| **Integrations & MCP** (`mcp-service`, `integrations`) | External Connectors | GitHub & Google Drive OAuth sync, approval-gated agent runs, and MCP tool grants. |

---

## System Architecture

```mermaid
flowchart TD
    Client["Next.js Console & Public Site"] --> Edge["Caddy TLS + Unprivileged Nginx Edge"]
    Edge --> GW["API Gateway (:8000) — Authority, Rate Limits & Circuit Breakers"]

    GW --> Auth["Auth & RBAC (:8008)"]
    GW --> Assist["Workforce Assistant (:8010)"]
    GW --> Retr["Hybrid Retrieval (:8001)"]
    GW --> Reas["Grounded Reasoning (:8002)"]
    GW --> Ing["Ingestion Pipeline (:8003)"]
    GW --> Know["Knowledge & Graph (:8005)"]
    GW --> Ops["Maintenance (:8007) / Compliance / Issues"]
    GW --> Voice["Voice Agent (LiveKit / Deepgram / ElevenLabs)"]
    GW -. Optional .-> OM["Data Intelligence (OpenMetadata + ES)"]

    Auth & Assist & Retr & Reas & Ing & Know & Ops --> PG[("PostgreSQL 18 + pgvector (RLS)")]
    GW & Ops --> Redis[("Redis 7.4 (AOF / Rate Limits)")]
    Know --> Neo4j[("Neo4j 5.26 (Asset Graph)")]
    Ing & Know --> S3[("Private Object Storage (S3 / R2)")]
```

---

## Low-Level Design (LLD), Data Structures & Databases

### Key LLD Patterns & Data Structures
- **Positive Policy Inventory (`POLICIES`):** Every `/api/v1/*` route maps to an immutable `Policy(realm, category, permission, service, application)` record in the Gateway; unregistered routes fail closed with `404`.
- **Versioned Evidence Chain:** `knowledge_documents` → `knowledge_versions` → `knowledge_chunks` → `knowledge_live_passages`, preserving immutable citation anchors even as documents are re-indexed.
- **Hybrid RRF Scoring:** Dense vector similarity and sparse lexical rank lists are fused via Reciprocal Rank Fusion, returning per-chunk provenance and verbatim quotes.
- **Idempotency & Resilience:** AI mutations require an `Idempotency-Key` UUID (`governance.reserve`) to prevent duplicate execution; upstream calls use per-service timeouts, bounded retries (idempotent reads only), and state-machine circuit breakers.
- **Graph Projection:** Authoritative PostgreSQL asset UUIDs project into Neo4j (`GraphDocument -[:OWNS]-> GraphFact`, `SUBJECT`/`OBJECT` → `GraphEntity`) with live tenant filtering.

### Databases & Storage Layer
| Store | Engine | Purpose |
| --- | --- | --- |
| **Primary Operational & Vector DB** | PostgreSQL 18 + `pgvector` (Supabase / self-hosted) | Identity, tenancy, RLS policies, document versions, vector embeddings, audit ledger. |
| **Cache & Rate-Limit Store** | Redis 7.4 (AOF persistence) | Sliding-window rate limits, ephemeral session/queue coordination. |
| **Knowledge Graph** | Neo4j 5.26 Community | Equipment hierarchies, entity relationships, root-cause impact traversal. |
| **Object Vault** | Private S3 / Cloudflare R2 | Encrypted raw engineering files, parsed figures, and artifacts. |
| **Metadata Search *(Optional)*** | Elasticsearch 9.3 + OM Postgres | Isolated OpenMetadata catalog indexing and lineage search. |

---

## API Contracts & Security

- **API Contracts:** Versioned `/api/v1/*` JSON REST and WebRTC/SSE endpoints validated with strict Pydantic v2 schemas, standardized `X-Request-ID` tracing, and `X-Axios-Policy-Code` policy diagnostics. Internal service calls authenticate via scoped `AXIOS_SERVICE_KEY_*` and `AXIOS_OPERATOR_KEY` credentials.
- **Identity & Tenant Isolation:** WorkOS B2B/B2C separation, `HttpOnly`/`SameSite=Lax`/`Secure` cookies, server-validated `workspaceContext` (zero trust in client storage), PostgreSQL Row-Level Security (RLS), and least-privilege `axios_runtime` DB roles (`AXIOS_RUNTIME_DSN` separated from `AXIOS_MIGRATION_DSN`).
- **Desktop-Only Enforcement:** Multi-signal detection (`User-Agent`, `Sec-CH-UA-*` Client Hints, hardware pointer/hover/touch capabilities) enforced at login, OAuth callback, `/workspace`, and all Gateway auth/protected endpoints.
- **Infrastructure Hardening:** Non-root (`65532:65532`), `read_only: true` containers with `cap_drop: [ALL]`, `no-new-privileges:true`, internal-only `app` Docker network, Caddy TLS + Nginx Edge header sanitization, and automated SBOM/image vulnerability CI gates.

---

## OpenMetadata & Data Intelligence

Axios integrates **OpenMetadata (`2.0.10`)** as an optional, independently deployable Data Intelligence layer (`--profile data-intelligence`) for organizations that require enterprise metadata cataloging, lineage tracking, and natural-language catalog Q&A:

- **Isolated Stack Topology:** Runs as a self-contained stack on a private `om-private` Docker network (`om-server`, `om-migrate`, `elasticsearch:9.3.0`, and a dedicated `om-db` PostgreSQL 18 instance) with explicit CPU/RAM limits so heavy metadata indexing cannot starve the core API Gateway.
- **Authenticated Bridge:** The Gateway routes `/api/v1/data-intelligence/*` (RBAC-gated via `workspace.read`, `query.run`, and `organization.manage`) to the `data-intelligence-service` adapter using scoped `AXIOS_SERVICE_KEY_METADATA` credentials and RSA key-pair JWT signing (`/etc/axios-jwt/private_key.der` & `public_key.der`).
- **Asset-Link Governance:** Links physical industrial assets in Axios's PostgreSQL `assets_registry` to OpenMetadata catalog entities (`/api/v1/data-intelligence/asset-link`), keeping operational knowledge and data governance unified.

---

## API Gateway & Production Engineering

Axios is engineered around a **zero-trust, fail-closed API Gateway** (`gateway/`, `:8000`) designed for predictable production operation:

### Request Lifecycle & Resilience
- **Positive Policy Inventory (`POLICIES`):** Every `/api/v1/*` method and path must match an explicit `Policy(realm, category, permission, service, application)` contract. Unregistered or legacy routes fail closed with `404`.
- **Middleware Pipeline:** `CORSMiddleware` (strict `AXIOS_CONSOLE_ORIGINS` allowlist) → `RequestIDMiddleware` (`X-Request-ID`) → `SecurityHeadersMiddleware` (`HSTS`, `X-Frame-Options: DENY`, `Accept-CH`) → `BodyLimit` (streaming size enforcement: 51 MB ingestion, 3 MB voice audio, 1 MB standard) → `Authority`.
- **Resilience & Idempotency:** Upstream calls use round-robin load balancing, per-service timeouts, bounded retries (enabled only for idempotent retrieval), state-machine circuit breakers, Redis sliding-window rate limiting, and mandatory `Idempotency-Key` UUID reservation (`governance.reserve`) on AI mutations.

### Production Hardening & Release Controls
- **Startup Production Invariants:** When running in production mode, the Gateway refuses to start unless HTTPS console origins, `debug=false`, 32+ char `AXIOS_OPERATOR_KEY`, TLS Redis (`rediss://`), `sslmode=verify-full` PostgreSQL, private `s3` object storage, and WorkOS API keys are configured.
- **Least-Privilege Database Access:** Runtime containers connect exclusively as the restricted `axios_runtime` role (`AXIOS_RUNTIME_DSN`, `AXIOS_DB_POOL_MAX=12`, PostgreSQL RLS enforced); schema migrations execute separately via `AXIOS_MIGRATION_DSN`.
- **Container & Edge Isolation:** Production Compose (`infra/compose.release.yml` + `infra/compose.linux-vm.yml`) runs **Caddy** (automatic Let's Encrypt TLS) → **Unprivileged Nginx Edge** (blocks `/__gateway`, `/metrics*`, `/readyz`, `/healthz` publicly) → **non-root (`65532:65532`), `read_only: true`** containers (`cap_drop: [ALL]`, `no-new-privileges:true`) on an internal-only `app` network.
- **Zero-Downtime Rollouts, Observability & Capacity:** `infra/release/rollout.sh` enforces `@sha256:` image digest pinning, scales `gateway=2`, gates on `/readyz`, and auto-rolls back on failure. Telemetry flows to **Prometheus, Grafana, Loki, and Tempo**; core API throughput is benchmarked at **40 RPS** (`39.78–39.92 RPS`, `0` drops, `P95 = 416–514ms`) using `k6`, alongside automated SBOM generation and container vulnerability CI gates (`.github/workflows/release-quality.yml`).

---

## Tools, Platforms & Tech Stack

| Layer | Technologies & Platforms |
| --- | --- |
| **Frontend & Edge** | Next.js (App Router), React, TypeScript, Tailwind CSS, Vercel, Caddy 2.9, Nginx Unprivileged 1.28 |
| **Backend & Orchestration** | Python 3.12, FastAPI, Uvicorn, Pydantic v2, httpx, LangGraph, LangChain Core |
| **AI, LLM & Voice** | Google Gemini, Groq, OpenRouter, Amazon Bedrock, LiveKit (`v1.13.9`), Deepgram (`nova-3` STT), ElevenLabs (`eleven_flash_v2_5` TTS) |
| **Identity & Connectors** | WorkOS (B2B SSO & B2C Evaluation), GitHub OAuth, Google Drive OAuth, Model Context Protocol (MCP), SMTP |
| **Databases & Catalog** | Supabase / PostgreSQL 18 + `pgvector` (RLS), Redis 7.4, Neo4j 5.26 Community, OpenMetadata 2.0.10, Elasticsearch 9.3, AWS S3 / Cloudflare R2 |
| **Observability, Testing & CI** | Prometheus, Grafana, Loki, Tempo, OpenTelemetry, `k6` Load Testing, Pytest, GitHub Actions (SBOM & Image Scanning) |

---

## Author & Links

- **Name:** Musa Qureshi *(Creator & Owner)*
- **Email:** [musaqureshi0000@gmail.com](mailto:musaqureshi0000@gmail.com)
- **Portfolio:** [https://qureshimusa.vercel.app/](https://qureshimusa.vercel.app/)
- **LinkedIn:** [https://linkedin.com/in/musaqureshi](https://linkedin.com/in/musaqureshi)
- **Website:** [https://axiosia.xzy](https://axiosia.xzy)
- **Live Demo:** [https://main.d3eih13i37l72p.amplifyapp.com/](https://main.d3eih13i37l72p.amplifyapp.com/)
