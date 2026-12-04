<div align="center">
  <img src="client/public/axios-logo.png" alt="Axios Logo" width="140" />
  <h1>Axios AI</h1>
  <p><strong>Intelligent Layer for Industrial Operation and Organizational Knowledge</strong></p>
  <p>
    <a href="https://axiosia.xzy">Website</a> &middot;
    <a href="https://main.d3eih13i37l72p.amplifyapp.com/">Live App</a> &middot;
    <a href="https://www.loom.com/share/de01322c54414b258f5ba9fececebea8">Demo Video</a> &middot;
    <a href="#presentation-deck">Presentation Deck</a> &middot;
    <a href="#high-level-system-architecture">Architecture</a> &middot;
    <a href="#engineering-benchmarks-and-verification">Benchmarks</a> &middot;
    <a href="#technical-documentation-index">Docs</a>
  </p>
  <p>
    <img src="https://img.shields.io/badge/Python-3.12-3776AB?style=flat-square" alt="Python 3.12" />
    <img src="https://img.shields.io/badge/FastAPI-0.165-009688?style=flat-square" alt="FastAPI 0.165" />
    <img src="https://img.shields.io/badge/Next.js-16.5-000000?style=flat-square" alt="Next.js 16.5" />
    <img src="https://img.shields.io/badge/PostgreSQL-18%20%2B%20pgvector-336791?style=flat-square" alt="PostgreSQL 18 + pgvector" />
    <img src="https://img.shields.io/badge/Neo4j-5.26-008CC1?style=flat-square" alt="Neo4j 5.26" />
    <img src="https://img.shields.io/badge/Release_Status-Staging_Candidate-B45309?style=flat-square" alt="Release Status: Staging Candidate" />
  </p>
</div>

---

**Axios AI** is an industrial and organizational knowledge infrastructure platform. It unifies engineering drawings, P&IDs, standard operating procedures (SOPs), maintenance records, compliance standards, telemetry streams, and enterprise metadata into a governed, citation-grounded workspace. Rather than operating as a standalone chatbot or generic RAG wrapper, Axios enforces multi-tenant PostgreSQL Row-Level Security (RLS), canonical equipment asset identity, graph-backed context traversal, and verifiable evidence chains across every query, voice turn, and agent workflow.

---

## Why I Built Axios

**The information exists. The context doesn't.**

Across industrial plants and modern enterprises, critical operational knowledge is trapped in disconnected silos—engineering drawings, OEM manuals, maintenance logs, compliance checklists, spreadsheets, and legacy databases. Generic AI tools sit outside this reality: they can summarize an isolated file, but they cannot reason across equipment history, relational metadata, and organizational permissions.

<table>
  <tr>
    <td width="50%" valign="top">
      <h2>19%</h2>
      <p>of interaction workers' time spent searching for and gathering information.</p>
      <sub><a href="https://www.mckinsey.com/mgi/media-center/social-media-productivity-payoff">McKinsey Global Institute, 2012</a></sub>
    </td>
    <td width="50%" valign="top">
      <h2>62%</h2>
      <p>of surveyed workers struggle with excessive information search time.</p>
      <sub><a href="https://www.microsoft.com/en-us/worklab/work-trend-index/will-ai-fix-work">Microsoft Work Trend Index, 2023</a></sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h2>68%</h2>
      <p>of surveyed workers struggle with the pace and volume of work.</p>
      <sub><a href="https://www.microsoft.com/en-us/worklab/work-trend-index/ai-at-work-is-here-now-comes-the-hard-part">Microsoft &amp; LinkedIn, 2024</a></sub>
    </td>
    <td width="50%" valign="top">
      <h2>76%</h2>
      <p>of surveyed workers report their preferred AI tools lack business context.</p>
      <sub><a href="https://www.salesforce.com/news/stories/ai-tools-lack-job-context/">Salesforce &amp; YouGov, 2026</a></sub>
    </td>
  </tr>
</table>

I built Axios because organizations do not suffer from a shortage of documents or models—they suffer from missing continuity between them. In high-stakes industrial and engineering environments, every question depends on asset lineage, past failures, active procedures, and verified authority. Axios is designed as a persistent, context-aware intelligence layer that connects those signals into one verifiable memory before an answer is ever generated.

*The goal is not better search. It's less search.*

---

## Engineering Highlights

| Metric | Verified Result | Scope & Evidence |
| --- | --- | --- |
| **Gateway Short-Run Throughput** | **39.78–39.92 RPS** (6 matched runs, 0 drops, 0 unexpected failures) | Local 40 RPS `k6` (`P95 = 416.2–513.6 ms`, `loop.p95 = 1.34–1.98 ms`), [Task 14B Capacity](docs/task14b/capacity.md) |
| **Hybrid Retrieval Quality** | **1.0000 Recall@5**, **1.0000 MRR**, **0.9847 nDCG@5** | 14 technical docs / 29 passages / 21 synthetic queries, [AI Evaluation](docs/task14a/ai-evaluation.md) |
| **Parser & OCR Recovery** | **48 / 48** expected fields, **42** citation spans across **12** files | Local Docker parser corpus (`docling-slim`, `pdfplumber`, `RapidOCR`), [Regressions](docs/task14b/regressions.md) |
| **Database & Graph Optimization** | Neo4j hits **2,413 &rarr; 19**; Private history **260.500 &rarr; 1.148 ms P95** | Cypher `PROFILE` & PostgreSQL 18.6 matched workload, [Graph](docs/task13a1/graph.md) &middot; [DB Verification](docs/database/verification.md) |
| **Realtime Voice Turn Latency** | **1,045–1,183 ms** first browser audio after synthetic speech | LiveKit `1.13.9` + Deepgram `nova-3` + ElevenLabs `flash_v2_5`, [Voice](docs/task11/verification.md) |
| **Security & Regression Suites** | **13/13** live auth checks; **133** Task 14A + **36** standalone + **13** SBOMs | Local verified suites; upstream container advisories remain release-blocking, [Security](docs/task14b/security.md) |

---

## Table of Contents

1. [Problem Statement and Product Vision](#problem-statement-and-product-vision)
2. [Presentation Deck](#presentation-deck)
3. [Complete Platform Capability Inventory](#complete-platform-capability-inventory)
4. [High-Level System Architecture](#high-level-system-architecture)
5. [Intelligence Pipeline and Retrieval Architecture](#intelligence-pipeline-and-retrieval-architecture)
6. [Document Intelligence and Ingestion](#document-intelligence-and-ingestion)
7. [Knowledge Graph and Industrial Asset Intelligence](#knowledge-graph-and-industrial-asset-intelligence)
8. [Real-Time Voice Architecture](#real-time-voice-architecture)
9. [Authentication, Tenancy and Enterprise Security](#authentication-tenancy-and-enterprise-security)
10. [Database Engineering and Low-Level Design](#database-engineering-and-low-level-design)
11. [API Gateway and Production Engineering](#api-gateway-and-production-engineering)
12. [MCP, Integrations and Agent Workflows](#mcp-integrations-and-agent-workflows)
13. [Data Intelligence Powered by OpenMetadata](#data-intelligence-powered-by-openmetadata)
14. [Observability, DevOps and Software Supply-Chain Security](#observability-devops-and-software-supply-chain-security)
15. [Engineering Benchmarks and Verification](#engineering-benchmarks-and-verification)
16. [Complete Technology Inventory](#complete-technology-inventory)
17. [Repository Structure and Developer Experience](#repository-structure-and-developer-experience)
18. [Technical Documentation Index](#technical-documentation-index)
19. [Project Maturity and Release Status](#project-maturity-and-release-status)
20. [Creator & Recognition](#creator--recognition)

---

## Problem Statement and Product Vision

Industrial organizations already possess critical operational knowledge, but it is fragmented across incompatible formats and disconnected systems: P&ID engineering schematics, OEM manuals, SOPs, inspection reports, maintenance logs, compliance checklists, spreadsheets, and relational data warehouses. When an engineer asks *"What happened to Pump P-101?"*, generic keyword or vector search only returns documents containing the string `P-101` without connecting maintenance history, prior failure modes, operating limits, or active compliance requirements.

Axios connects **documents, canonical equipment assets, organizational knowledge, structured metadata, and operational workflows** inside a single governed boundary:

- **Engineers & Field Technicians:** Query equipment limits, P&ID tag relationships (`PT-101`, `VLV-204`, `P-101`), and SOP steps via text or voice with exact page, section, and offset citations.
- **Maintenance Teams:** Log append-only inspection/failure events, ingest bounded sensor telemetry channels, and run advisory anomaly checks linked to canonical asset UUIDs.
- **Compliance Reviewers:** Pin immutable requirement revisions, map active document evidence to controls, surface unbacked gaps, and record locked human review decisions.
- **Data Teams & Decision-Makers:** Optionally connect OpenMetadata to inspect data catalog schemas, SQL view lineage, data quality verdicts, and glossary terms alongside plant assets.

---

## Presentation Deck

<div align="center">
  <img src="docs/presentation/slides/preview.gif" alt="Axios AI Presentation Preview" width="880" />
</div>

<details>
<summary><strong>View All Slides (01–09)</strong></summary>

#### Slide 01

<div align="center">
  <img src="docs/presentation/slides/slide-01.png" alt="Slide 01 — Axios AI" width="860" />
  <p><strong>1 / 9</strong> &nbsp;&middot;&nbsp; <a href="#slide-02">Next &rarr;</a></p>
</div>

#### Slide 02

<div align="center">
  <img src="docs/presentation/slides/slide-02.png" alt="Slide 02 — The Problem" width="860" />
  <p><a href="#slide-01">&larr; Previous</a> &nbsp;&middot;&nbsp; <strong>2 / 9</strong> &nbsp;&middot;&nbsp; <a href="#slide-03">Next &rarr;</a></p>
</div>

#### Slide 03

<div align="center">
  <img src="docs/presentation/slides/slide-03.png" alt="Slide 03 — The Cost" width="860" />
  <p><a href="#slide-02">&larr; Previous</a> &nbsp;&middot;&nbsp; <strong>3 / 9</strong> &nbsp;&middot;&nbsp; <a href="#slide-04">Next &rarr;</a></p>
</div>

#### Slide 04

<div align="center">
  <img src="docs/presentation/slides/slide-04.png" alt="Slide 04 — Why Search Fails" width="860" />
  <p><a href="#slide-03">&larr; Previous</a> &nbsp;&middot;&nbsp; <strong>4 / 9</strong> &nbsp;&middot;&nbsp; <a href="#slide-05">Next &rarr;</a></p>
</div>

#### Slide 05

<div align="center">
  <img src="docs/presentation/slides/slide-05.png" alt="Slide 05 — The Approach" width="860" />
  <p><a href="#slide-04">&larr; Previous</a> &nbsp;&middot;&nbsp; <strong>5 / 9</strong> &nbsp;&middot;&nbsp; <a href="#slide-06">Next &rarr;</a></p>
</div>

#### Slide 06

<div align="center">
  <img src="docs/presentation/slides/slide-06.png" alt="Slide 06 — The Product" width="860" />
  <p><a href="#slide-05">&larr; Previous</a> &nbsp;&middot;&nbsp; <strong>6 / 9</strong> &nbsp;&middot;&nbsp; <a href="#slide-07">Next &rarr;</a></p>
</div>

#### Slide 07

<div align="center">
  <img src="docs/presentation/slides/slide-07.png" alt="Slide 07 — What It Changes" width="860" />
  <p><a href="#slide-06">&larr; Previous</a> &nbsp;&middot;&nbsp; <strong>7 / 9</strong> &nbsp;&middot;&nbsp; <a href="#slide-08">Next &rarr;</a></p>
</div>

#### Slide 08

<div align="center">
  <img src="docs/presentation/slides/slide-08.png" alt="Slide 08 — Validation & Recognition" width="860" />
  <p><a href="#slide-07">&larr; Previous</a> &nbsp;&middot;&nbsp; <strong>8 / 9</strong> &nbsp;&middot;&nbsp; <a href="#slide-09">Next &rarr;</a></p>
</div>

#### Slide 09

<div align="center">
  <img src="docs/presentation/slides/slide-09.png" alt="Slide 09 — Closing" width="860" />
  <p><a href="#slide-08">&larr; Previous</a> &nbsp;&middot;&nbsp; <strong>9 / 9</strong></p>
</div>

</details>

---

## Complete Platform Capability Inventory

| Capability | Primary Implementation | What It Does & How It Works | Persistence & Security | Status |
| --- | --- | --- | --- | --- |
| **Enterprise Search & Hybrid Retrieval** | `shared/knowledge/retrieval.py`, `retrievel-service` | Seven-stage retrieval pipeline combining dense `pgvector`, sparse PostgreSQL FTS / BM25L, and exact tag matching via Reciprocal Rank Fusion (`k=60`) and cross-encoder reranking. | Queries `knowledge.live_passages` under PostgreSQL RLS (`workspace.read` / `query.run`). | **Staging Candidate** |
| **Document Intelligence & Ingestion** | `shared/knowledge/ingestion.py`, `parsers/engine.py`, `Ingestion-service` | Validates uploads (MIME magic bytes, extension, SHA-256 deduplication), stores originals in private S3/R2, runs a credential-free parser subprocess (`docling-slim`, `pdfplumber`, `RapidOCR`), and indexes versioned chunks. | `knowledge.documents`, `versions`, `chunks`, `artifacts`, `index_jobs`; `documents.upload` permission. | **Staging Candidate** |
| **Workforce Assistant & Grounded Reasoning** | `shared/knowledge/chat.py`, `assistant-service`, `reasoning-service` | Assembles authorized passage evidence first, routes inference across Gemini/Groq/OpenRouter/Bedrock, enforces zero-evidence abstention, and persists citations. | `knowledge.conversations`, `messages`, `citations`; requires `Idempotency-Key` UUID (`governance.reserve`). | **Limited Fixture Verified** |
| **Knowledge Graph & Asset Intelligence** | `knowledge-service`, `shared/knowledge/graph.py` | Projects reviewed PostgreSQL facts and canonical `assets.registry` UUIDs into Neo4j (`GraphDocument`, `GraphFact`, `GraphEntity`) with bounded-depth tenant-partitioned traversal. | PostgreSQL `graph.*` + `assets.*` authoritative; Neo4j `5.26` projection synced via durable worker. | **Staging Candidate** |
| **Predictive Maintenance & Telemetry** | `shared/operations/routes.py`, `maintenance-service` | Records append-only equipment events, ingests batched sensor observations (up to 100/batch, idempotent event keys), and runs bounded trailing median/MAD advisory checks (120-point window). | `maintenance.*` & `telemetry.*` schemas with `operations.read` / `operations.write` RBAC and RLS. | **Advisory / Limited** |
| **Compliance & Safety Intelligence** | `shared/operations/routes.py`, `compliance-service` | Manages versioned regulatory/safety requirement revisions, links assessments to canonical assets and active evidence chunks, and records lock-protected human reviews and JSON audit reports. | `compliance.*` schemas; `operations.review` RBAC; evidence revocation hides dependent assessments. | **Advisory / Limited** |
| **Real-Time Voice Intelligence** | `shared/workspace_services/voice.py`, `rtc.py`, `services/voice-service` | LiveKit WebRTC media rooms with Silero VAD, Deepgram `nova-3` STT, Axios hybrid retrieval/reasoning, and ElevenLabs `eleven_flash_v2_5` TTS streaming with interruption handling. | `voice.*` schema + Redis room bindings; `1.18 s` first audio on synthetic turn; single-use turn replay protection. | **Local Integration Candidate** |
| **Enterprise Integrations** | `shared/integrations/connectors.py`, `routes.py` | PKCE OAuth connectors for exact GitHub file paths (`owner/repo/path`) and Google Drive file IDs (up to 1 MiB) with Fernet-encrypted tokens and revision-checked sync. | `integrations.*` schema; 15-minute source freshness lease; owner-only copies; `organization.manage` RBAC. | **Limited Staging** |
| **MCP Gateway & Agent Workflows** | `services/mcp-service`, `shared/integrations/tools.py` | Stateless Streamable HTTP MCP server (`mcp==1.30.0`) exposing 4 typed read tools with SHA-256-hashed bearer grants; 4-step checkpointed LangGraph-style plans with 10-min admin approval expiry. | `integrations.mcp_grants`, `runs`, `run_steps`; 64 KiB cap, 8 concurrent dispatch slots. | **Limited Staging** |
| **Issues & Requests** | `shared/workspace_services/issues.py` | Operational ticketing linked to canonical assets, maintenance events, and source document ACLs with assignment and lifecycle state transitions. | `issues.*` schema; `documents.upload` / `workspace.read` RBAC + RLS. | **In-App Staging Candidate** |
| **Notifications** | `shared/workspace_services/notifications.py`, `shared/notification-service` | In-app notification inbox, read/read-all state, per-principal preferences, and retryable SMTP delivery queue. | `notify.*` schema; `workspace.read` RBAC; live SMTP delivery pending staging credentials. | **In-App Staging Candidate** |
| **Data Intelligence, Lineage & Governance** | `services/data-intelligence-service`, `shared/integrations/metadata.py` | Optional OpenMetadata `2.0.10` integration providing catalog search, SQL view lineage, data quality verdicts, glossary terms, asset-to-table links, and masked source credentials. | Isolated `om-db` Postgres + Elasticsearch `9.3.0`; disabled by default per org; graceful `503` degradation. | **Optional Staging Candidate** |
| **Organizational Admin & Access Governance** | `shared/auth/foundation/routes.py`, `shared/organizational_service/router.py` | WorkOS B2B/B2C authentication, invitation acceptance, role updates (`OWNER`/`ADMIN`/`MEMBER`/`VIEWER`), audit log queries, desktop-only enforcement, and evaluation quotas. | `identity.*`, `tenancy.*`, `organizations.*`, `governance.*`; server-validated `workspaceContext`. | **Staging Candidate** |

---

## High-Level System Architecture

Axios separates **authoritative Gateway modules** (mounted directly in `gateway/app/main.py`) from **independently running local/container processes** (`run_services.py`) and **optional Docker profiles** (`--profile voice`, `--profile graph`, `--profile data-intelligence`).

```mermaid
flowchart LR
    User["Desktop Browser<br/>(Next.js 16.5 Console)"] --> Caddy["Caddy 2.9 TLS Proxy<br/>(HTTPS Termination)"]
    Caddy --> Edge["Nginx Unprivileged Edge<br/>(Header & Route Filter)"]
    Edge --> GW["API Gateway<br/>(Authority, Rate Limit, Circuit Breaker)"]

    subgraph Embedded["Gateway-Mounted Authoritative Routers"]
        AuthR["Foundation Auth & Org RBAC"]
        KnowR["Knowledge, Search & Chat"]
        OpsR["Operations (Maint / Telemetry / Compliance)"]
        IntR["Integrations, Issues, Notifications, Voice RTC"]
    end

    GW --- Embedded

    subgraph Standalone["Standalone & Companion Services"]
        Retr["Retrieval Service"]
        Reas["Reasoning Service"]
        Ing["Ingestion & Parser Worker"]
        Know["Knowledge & Graph Service"]
        Comp["Compliance & Maintenance"]
        AuthS["Auth & Workforce Assistant"]
        MCP["MCP Companion"]
        Voice["LiveKit + Voice Agent"]
        DI["Data Intelligence Adapter"]
    end

    GW --> Standalone

    subgraph Data["Data & Storage Perimeter"]
        PG[("PostgreSQL 18 + pgvector<br/>(17 schemas, 67 tables, 72 RLS)")]
        Redis[("Redis 7.4<br/>(Rate limits & room state)")]
        Neo4j[("Neo4j 5.26<br/>(Asset Graph)")]
        S3[("Private S3 / R2<br/>(Raw & parsed vault)")]
        OM[("Optional OpenMetadata 2.0.10<br/>+ Elasticsearch 9.3 + om-db")]
    end

    Embedded --> PG & Redis & S3
    Know --> Neo4j
    Voice --> Redis
    DI -. "--profile data-intelligence" .-> OM
```

### Runtime & Deployment Distinction
- **Local Development (`run_services.py`):** Launches 8 Python services on localhost (Retrieval, Reasoning, Ingestion, Knowledge, Compliance, Maintenance, Auth, Assistant, and Gateway) plus optional MCP and Voice companions, backed by Dockerized PostgreSQL, Redis, Neo4j, and LiveKit.
- **Prepared Linux Compose Topology (`infra/compose.release.yml` + `infra/compose.linux-vm.yml`):** Hardened non-root, `read_only: true` container stack with Caddy TLS, Nginx Edge, Gateway, Next.js Console (or Vercel), and self-hosted Redis on an internal-only `app` network. *This deployment topology is prepared and validated in local Compose fixtures; remote staging/production provisioning has not yet been executed.*
- **Optional OpenMetadata (`infra/compose.data-intelligence.yml`):** Isolated on `om-private` network (`om-server`, `om-migrate`, `om-search`, `om-db`) so metadata indexing never contends with core API latency.

---

## Intelligence Pipeline and Retrieval Architecture

Implemented in `shared/knowledge/retrieval.py` and `shared/knowledge/chat.py`, Axios executes a **seven-stage retrieval pipeline** before any LLM generation occurs:

1. **Query Understanding (`understand`):** Normalizes P&ID and instrumentation tags (`P & ID` &rarr; `pid`, `PT 101` &rarr; `PT-101`, `VLV-204`), expands domain aliases (`sop`, `ppe`, `vfd`, `dp`), corrects common industrial typos (`maintainance`, `presure`, `temprature`), and extracts up to 8 tag tokens and 32 non-stopword terms.
2. **Retrieval Planning (`plan`):** Selects execution channels based on requested mode (`HYBRID`, `DENSE`, `SPARSE`, `EXACT`) and tag presence.
3. **Authorization Scoping (`constraints` + RLS):** Every query binds `identity.bind_session` and queries `knowledge.live_passages`—a PostgreSQL view filtering strictly to active document revisions, active index generations, and caller-accessible tenant/workspace ACLs.
4. **Hybrid Retrieval (`candidates`):** Executes parallel bounded lookups across dense `pgvector` cosine similarity, sparse PostgreSQL full-text search (and BM25L in standalone retrieval), and exact identifier/tag matching, bounded by `SLOTS = BoundedSemaphore(AXIOS_SEARCH_CONCURRENCY)`.
5. **Reciprocal Rank Fusion (RRF):** Merges ranked channel lists using `AXIOS_SEARCH_RRF_K = 60`:

$$\text{RRF}(d) = \sum_{c \in C} \frac{1}{k + \text{rank}_c(d)}, \quad k = 60$$

6. **Reranking:** Applies a pinned local MiniLM cross-encoder to top fused candidates when `rerank=True`.
7. **Evidence Assembly (`assemble` & `checked_evidence`):** Expands surrounding parent/neighboring chunks, verifies active citation anchors, and passes only authorized excerpts to the reasoning layer.

### Grounded Reasoning, Abstention & AI Evaluation
- **Zero-Evidence Abstention:** If no authorized passage meets the threshold (e.g., cross-tenant queries), the Assistant abstains locally with zero citations and makes **zero external LLM calls**.
- **Multi-Provider Routing:** Supports Google Gemini, Groq, OpenRouter, and Amazon Bedrock via configured API keys, plus LangGraph-backed stateful workflows (`langgraph==0.2.45` in Maintenance).
- **Verified Evaluation (`docs/task14a/ai-evaluation.md`):** Evaluated on 14 technical documents, 29 passages, and 21 synthetic English questions (including 2 unanswerable queries):

| Profile | Recall@5 | Precision@5 | MRR | nDCG@5 | Context Relevance | P95 (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| **Keyword** | 0.9211 | 0.3053 | 0.9474 | 0.9128 | 0.4246 | 181.52 |
| **Dense** | 0.9474 | 0.3158 | 1.0000 | 0.9831 | 0.4947 | 390.80 |
| **Hybrid** | **1.0000** | **0.3368** | **1.0000** | **0.9847** | 0.4158 | 461.24 |
| **Hybrid + Rerank** | **1.0000** | **0.3368** | **1.0000** | 0.9795 | 0.4202 | 475.91 |

All four profiles returned zero hits on both no-source queries. On the 6-case live Gemini 3.5 Flash-Lite probe, all 5 answerable cases returned `200` with 6/6 relevant citations, 0 unsupported claims, resistance to an embedded irrelevant prompt injection, and local abstention on the unauthorized foreign-tenant case (median `5,286.7 ms`, range `1,452.6–7,578.1 ms`). *Limitation: Groq and OpenRouter rejected configured test credentials during Task 14A, so their generation quality remains unmeasured, and combined document + OpenMetadata heterogeneous generation is not implemented.*

---

## Document Intelligence and Ingestion

Documents traverse a durable, idempotent lifecycle (`shared/knowledge/ingestion.py`, `worker.py`, `parsers/engine.py`):

1. **Admission & Deduplication:** Validates file extensions, MIME magic bytes, and size limits (`8 MiB` parser cap, `51 MiB` gateway upload limit); stores raw bytes in private S3/R2 (`boto3`) or local vault keyed by tenant/document digest.
2. **Credential-Free Parser Subprocess:** `shared/knowledge/parsers/engine.py` runs isolated from DB/API credentials, emitting bounded JSON lines (`MAX_OUTPUT = 12 MiB`, `MAX_PAGES = 160`):
   - **Office & Web (`docling-slim==2.155.0` + `defusedxml`):** `DOCX`, `PPTX` (slide-indexed), `XLSX` (sheet-indexed), `HTML`, plus zip-bomb/path-traversal checks (`<= 2,048` entries, `<= 64 MiB` uncompressed).
   - **PDF & Schematics (`pdfplumber==0.11.11`, `pypdfium2==5.15.2`):** Structural text, tables, and page rendering.
   - **Scanned Logs & Images (`rapidocr-onnxruntime==1.4.4`, `opencv-python-headless`, `Pillow`):** OCR on `PNG`, `JPG`/scanned PDFs, plus `CSV`, `MD`, and `TXT`.
3. **Versioned Indexing & Workers:** Durable `knowledge.index_jobs` with lease recovery chunk documents into `knowledge.chunks`, generate embeddings, extract identifier candidates (`PT-101`, `P-101`), and atomically flip the active `knowledge_live_passages` pointer.
4. **Verified Corpus Benchmark (`docs/task14b/regressions.md`):** Indexed all **12** corpus documents in `91.36 s`, recovering **48 / 48** expected fields and **42** exact citation spans.

---

## Knowledge Graph and Industrial Asset Intelligence

Axios combines **PostgreSQL as the authoritative system of record** with **Neo4j 5.26 Community** (`graphifyy[openai]==0.9.125`, `neo4j==5.28.2`) for multi-hop asset relationship traversal:

```mermaid
erDiagram
    assets_registry ||--o{ assets_mentions : "canonical UUID"
    knowledge_chunks ||--o{ assets_mentions : "reviewed evidence"
    knowledge_documents ||--o| graph_sync : "desired revision"
    Neo4j_GraphDocument ||--o{ Neo4j_GraphFact : "OWNS"
    Neo4j_GraphEntity ||--o{ Neo4j_GraphFact : "SUBJECT / OBJECT"
```

- **Canonical Asset Identity:** Reviewed document identifiers bind to reusable `assets.registry` UUIDs, linking equipment across P&IDs, maintenance logs (`maintenance.events`), telemetry channels (`telemetry.channels`), and compliance assessments (`compliance.assessments`).
- **Tenant-Partitioned Projection & Query Optimization:** `shared/knowledge/graph.py` projects reviewed facts into Neo4j with bounded traversal depth and live PostgreSQL scope revalidation. Rewriting the focused review Cypher query to resolve the unique fact key in a one-row subquery reduced logical database hits across 1,200 fixture facts from **2,413 to 19** (>99% reduction), though P95 tail latency (`8.91 ms` &rarr; `9.61 ms`) did not improve consistently (`docs/task13a1/graph.md`).
- **Advisory Maintenance & NASA C-MAPSS Transparency (`docs/task09/README.md`):** Runtime telemetry checks use a transparent trailing median/MAD outlier detector (120-observation window). On NASA FD001 C-MAPSS benchmarks, trailing median deviation achieved **31.03% precision / 2.25% recall** (5/20 engines), while early-cycle percentile limits achieved **47.11% precision / 91.75% recall** (20/20 engines, 10.69% false-alarm rate); Ridge RUL achieved **26.05 cycles MAE** vs **31.05** baseline. Neither offline model is deployed for live operational control or equipment certification.

---

## Real-Time Voice Architecture

Axios Voice (`services/voice-service`, `shared/workspace_services/voice.py`, `rtc.py`) provides hands-free industrial copilot sessions over WebRTC:

```
Microphone -> LiveKit 1.13.9 (WebRTC) -> Silero VAD -> Deepgram Nova-3 (STT)
    -> Axios Hybrid Retrieval & Grounded Reasoning -> ElevenLabs Flash v2.5 (TTS) -> Streaming Audio
```

- **Control & Media Plane:** The Gateway mints scoped, single-room LiveKit JWTs (`livekit-api==1.2.3`), enforces query quotas in PostgreSQL, tracks active room bindings in Redis, and blocks turn replay or requests after room closure.
- **VAD & Interruption Handling:** `livekit-agents[deepgram,elevenlabs,silero]==1.4.6` runs Silero voice activity detection, streams STT to Deepgram `nova-3`, calls Axios's scoped answer endpoint, and streams ElevenLabs `eleven_flash_v2_5` audio while cancelling active playback immediately when the user interrupts.
- **Verified Measurements (`docs/task11/verification.md` & `docs/task14a/platform.md`):**
  - **End-to-End Synthetic Browser Turns:** Final transcript `589–643 ms`; Axios retrieval/answer `55–93 ms`; first browser audio `1,045–1,183 ms` (`1.18 s`); interrupted follow-up cleanly aborted playout and cited page 7 / 15 bar limit.
  - **Concurrent Media Isolation:** 10 concurrent LiveKit rooms transported synthetic audio (`1,894.3 ms` median join, `1,403.9 ms` median first frame) with zero cross-tenant leakage between organizational and personal rooms.
  - **Limitations:** Direct ElevenLabs library voices returned `HTTP 402 paid_plan_required` on a free-tier key (verified using default voice `Bella`); physical microphone hardware, production provider concurrency, and commercial TTS rights remain unverified.

---

## Authentication, Tenancy and Enterprise Security

Axios implements a **dual-realm authentication and zero-trust authorization** model (`shared/auth/`, `gateway/app/policy/authority.py`):

- **WorkOS Dual-Realm Separation:**
  - **Evaluation (`evaluation` realm, B2C):** Password, email verification, and OAuth (`GoogleOAuth`, `GitHubOAuth`, `MicrosoftOAuth`, `AppleOAuth`) with metered query allowances and strict isolation from organizational tenants.
  - **Organizational (`organizational` realm, B2B):** Invited work-email and Google SSO flows bound to active `organizations.memberships` and RBAC roles (`OWNER`, `ADMIN`, `MEMBER`, `VIEWER`). Matching email addresses across realms map to separate `(realm, issuer, subject)` principals.
- **Server-Validated Identity & Admin Guards (Task 14B.1):** All identity, role, realm, and tenant permissions derive exclusively from `HttpOnly`/`SameSite=Lax`/`Secure` WorkOS session cookies validated by `/api/v1/auth/context` and PostgreSQL `identity.bind_session`. Client `localStorage`/`sessionStorage` manipulation cannot elevate roles or unlock `/workspace/admin` (`AUTH-01`..`AUTH-05` remediated; **13/13** live security checks passed).
- **PostgreSQL RLS & Least-Privilege Runtime:** Runtime queries execute under the restricted `axios_runtime` database role (`AXIOS_RUNTIME_DSN`) with 72 RLS policies across 31 tables, ensuring cross-tenant isolation and immediate permission/membership revocation.
- **Desktop-Only Access Policy (`shared/auth/device_policy.py`, `client/lib/device-policy.ts`):** Public pages and login pages remain viewable on mobile, while Evaluation and Organizational authentication, OAuth callbacks, `/workspace/*`, and protected APIs reject mobile/tablet devices (including iPadOS/Android "Request Desktop Website" modes via `User-Agent`, `Sec-CH-UA-*` Client Hints, `MacIntel` + `maxTouchPoints > 1`, and `(pointer: coarse)` + `(hover: none)` capability signals) with `HTTP 403` (`desktop_access_required`). *Limitation: raw CLI/HTTP clients spoofing all desktop headers without browser capability signals cannot be distinguished by headers alone.*

---

## Database Engineering and Low-Level Design

Axios's persistence layer spans **23 SQL migrations** across **17 PostgreSQL schemas**, **67 tables**, **36 explicit indexes**, and **72 RLS policies** (`database/migrations/`):

| Engine | Responsibility | Isolation & Recovery |
| --- | --- | --- |
| **PostgreSQL 18 + `pgvector`** (Supabase / self-hosted) | Authoritative relational core, `vector` embeddings, FTS, `assets.registry`, `governance.audit`, `knowledge.live_passages`, `maintenance`/`compliance`/`telemetry`. | Restricted `axios_runtime` role (`AXIOS_DB_POOL_MAX=12`); separate `AXIOS_MIGRATION_DSN`; WAL recovery verified (`docs/task14b/docker-recovery.md`). |
| **Redis 7.4** | Sliding-window rate limits, LiveKit room bindings, ephemeral coordination. | Internal `app` network, password-authenticated, AOF/RDB persistence verified (`PING`/`PONG`). |
| **Neo4j 5.26 Community** | Industrial entity/asset graph (`GraphDocument`, `GraphFact`, `GraphEntity`). | Bolt protocol with bounded heap (`256m–512m`) and pagecache (`128m`); startup & traversal verified. |
| **Private Object Storage (S3 / R2)** | Encrypted raw uploads, parsed figures, and artifacts (`AXIOS_OBJECT_BACKEND=s3`). | No public bucket access; accessed via `boto3` from authorized backend workers. |
| **OpenMetadata DB + Elasticsearch 9.3** *(Optional)* | Isolated catalog metadata, lineage, quality verdicts, and search index. | Dedicated `om-db` (Postgres 18) and `om-search` (ES 9.3.0) on `om-private` network. |

### Schema & Migration Safeguards
- Forward and rollback scripts (`database/rollback/`), `database/release_migrate.py`, and CI migration replay on clean and legacy-bootstrapped schemas.
- `governance.reserve` enforces idempotent AI execution keys; `knowledge.index_jobs` uses transactional worker leases; `assets.mentions` binds evidence chunks to canonical asset UUIDs without losing asset history when evidence is pruned.

---

## API Gateway and Production Engineering

The FastAPI Gateway (`gateway/app/main.py`, `gateway/app/policy/authority.py`) enforces **118 positive route policies** across **11 RBAC permissions**:

```mermaid
sequenceDiagram
    participant C as Console / Client
    participant E as Caddy TLS + Nginx Edge
    participant G as Gateway Authority
    participant R as Redis / PostgreSQL
    participant S as Upstream Service

    C->>E: HTTPS /api/v1/*
    E->>G: Forward (strips spoofed headers, blocks /__gateway & /metrics)
    G->>G: CORS Origin + Desktop-Only Policy + Streaming BodyLimit
    G->>R: Ingress Admission & Session / Tenant / RLS Context
    G->>R: Rate Limit & Idempotency-Key Reserve (AI routes)
    G->>S: Circuit Breaker + Round-Robin Proxy (Service Key)
    S-->>C: JSON / SSE Response + X-Request-ID
```

- **Production Startup Invariants:** In production mode, `gateway/app/main.py` aborts startup unless `AXIOS_CONSOLE_ORIGINS` uses HTTPS, `debug=false`, `AXIOS_OPERATOR_KEY` &ge; 32 chars, `AXIOS_REDIS_URL` uses `rediss://`, `AXIOS_RUNTIME_DSN` uses `sslmode=verify-full`, `AXIOS_OBJECT_BACKEND=s3`, and WorkOS keys are present.
- **Edge & Container Hardening (`infra/compose.release.yml`, `infra/compose.linux-vm.yml`):** Caddy 2.9 terminates TLS and blocks `/metrics*`, `/__gateway*`, `/readyz`, and `/healthz` publicly; unprivileged Nginx (`1.28-alpine`) fronts the internal edge proxy; application containers run non-root (`65532:65532`), `read_only: true`, `cap_drop: [ALL]`, `no-new-privileges:true`, `pids_limit: 192`, with bounded `tmpfs` mounts.
- **Controlled Rollout & Rollback (`infra/release/rollout.sh`):** Validates `@sha256:` pinned image digests, scales `gateway=2`, gates on `/readyz` health checks, and automatically restores `previous.env` on health-gate failure. *Note: Automated local Compose rollout/rollback is implemented, while sustained remote production zero-downtime operation has not yet been demonstrated.*

---

## MCP, Integrations and Agent Workflows

- **Model Context Protocol (`services/mcp-service`, `mcp==1.30.0`):** Exposes 4 typed, read-only tools (`evidence_search`, `document_list`, `knowledge_graph`, `asset_list`) over stateless Streamable HTTP (`/mcp`), delegating every call to the Gateway with SHA-256-hashed bearer grants (`64 KiB` body cap, 8 concurrent dispatch slots).
- **OAuth Connectors (`shared/integrations/connectors.py`):** Supports PKCE OAuth with Fernet-encrypted credentials (`AXIOS_CONNECT_ENCRYPTION_KEY`) for exact GitHub file paths and Google Drive file IDs (up to 1 MiB), enforcing a 15-minute source freshness check and token revocation on disconnect. *Live GitHub/Google OAuth consent flows still require staging credentials (`AXIOS_CONNECT_GITHUB_*`, `AXIOS_CONNECT_GOOGLE_*`).*
- **Human-Gated Agent Runs:** User-defined plans are capped at 4 steps under transactional row locks; sync/mutating steps require an explicit administrator approval bound to `(run_id, step, argument_digest)` with a 10-minute expiry.

---

## Data Intelligence Powered by OpenMetadata

Enabled optionally via `--profile data-intelligence` (`infra/compose.data-intelligence.yml`), Axios embeds **OpenMetadata 2.0.10** alongside **PostgreSQL (`om-db`)**, **Elasticsearch 9.3.0 (`om-search`)**, and the `data-intelligence-service` adapter:

- **Capabilities:** Data Catalog search, SQL view/column Lineage, automated Data Quality profiling & assertion verdicts, Business Glossary terms, Data Governance, metadata-aware Assistant Q&A, 15 governed native MCP metadata tools, and `assets.registry` asset-to-table linking.
- **Isolation & Outage Resilience:** Runs on `om-private` with explicit resource limits (OM `2 vCPU / 1792 MiB`, ES `1.5 vCPU / 1536 MiB`, `om-db` `1 vCPU / 512 MiB`, Adapter `0.75 vCPU / 256 MiB`) and RSA JWT key signing (`MASK_PASSWORDS_API=true`). Stopping the adapter returns `503` on catalog endpoints while core Axios knowledge search continues returning `200`.
- **Complement to Graphify:** Graphify + Neo4j models **unstructured engineering documents and physical equipment relationships**; OpenMetadata catalogs **structured enterprise databases, schemas, lineage, and quality**.
- **Verified Results (`docs/task14/verification.md`, `docs/task14b/regressions.md`):** Native PostgreSQL (7 records) and ClickHouse (6 records) ingestion, SQL view lineage, glossary persistence, and masked PostgreSQL quality checks (`SELECT`-only account, `fixture_expected_rows` Success, `fixture_failure_example` Failed) all passed. Under co-located 40 RPS load (`docs/task14b/capacity.md`), zero drops occurred (`39.78–39.92 RPS`, `P95 = 416.2–513.6 ms`).

---

## Observability, DevOps and Software Supply-Chain Security

- **Observability Stack (`infra/compose.observability.yml`):** OpenTelemetry SDK (`1.45.3`) exports traces to **Tempo (`2.9.0`)** and logs to **Loki (`3.5.3`)**; **Prometheus (`v3.5.0`)** scrapes Gateway metrics via `axios-operator` secret; **Grafana (`12.1.1`)** provisions Gateway dashboards (`infra/release/grafana/`), with Alertmanager rules (`alerts.yml`).
- **CI/CD & Supply Chain (`.github/workflows/release-quality.yml`, `infra/release/scan-images.sh`):** Runs SQL migration replay, Python/TypeScript checks, Trivy container scans, and CycloneDX SBOM generation across **13 image/dependency inventories** (`docs/task14b/security.md`).
- **Security Posture & Open Advisories:**
  - **Resolved:** All **8** `mcp` Python SDK advisories resolved by pinning `mcp==1.30.0`; **6** Data Intelligence accessibility contrast findings resolved (`1.61:1` &rarr; `6.85:1` light / `10.95:1` dark); **5** client-side auth/admin guards (`AUTH-01`..`AUTH-05`) remediated.
  - **Open Blockers:** Upstream container images retain non-zero Trivy findings (Gateway/Adapter: 53 High Debian `util-linux`/OpenSSL; Console: 2 High OpenSSL; Voice: 22 High; upstream OpenMetadata Ingestion, Elasticsearch, PostgreSQL/pgvector, and Neo4j carry Critical/High upstream advisories). Zero-critical on first-party Gateway/Console/Voice does **not** mean vulnerability-free; upstream image updates or time-limited security exceptions remain required before production release.

---

## Engineering Benchmarks and Verification

| Benchmark / Suite | Measured Result | Conditions & Supporting Report |
| --- | --- | --- |
| **Matched 40 RPS Capacity (6 Runs)** | **39.78–39.92 RPS**, **0 drops**, **0 unexpected failures**, **P95 416.2–513.6 ms**, `loop.p95` **1.34–1.98 ms** | 30 s `k6` schedules across `disabled`, `idle`, and `active` metadata sync on local 2-replica Docker host; 30 m & 2 h remote soaks pending ([Capacity](docs/task14b/capacity.md)) |
| **Graph Cypher Query Plan** | **2,413 &rarr; 19** logical DB hits (`>99%` reduction); P50 `8.11 &rarr; 7.53 ms`, P95 `8.91 &rarr; 9.61 ms` | Cypher `PROFILE` over 1,200 fixture facts in Neo4j; tail latency did not consistently improve ([Graph](docs/task13a1/graph.md)) |
| **PostgreSQL 18.6 Matched Workload** | Private conversations **260.500 &rarr; 1.148 ms P95** (`12,732 &rarr; 149` buffer hits); Artifact preview **1.057 &rarr; 0.488 ms P95** (`332 &rarr; 15` hits) | Warm single-client reads on 8 tenants / 8,000 rows per table ([DB Verification](docs/database/verification.md)) |
| **Realtime Voice Turn** | **1.18 s** (`1,182 ms`) organizational / `1,183 ms` personal first browser audio | Local LiveKit + Deepgram `nova-3` + ElevenLabs `flash_v2_5` (`Bella`) with synthetic speech ([Voice](docs/task11/verification.md)) |
| **Parser Corpus** | **48 / 48** expected fields, **42** citation spans across **12** documents (`91.36 s`) | Local Docker parser worker across PDF, DOCX, PPTX, XLSX, HTML, CSV, MD, TXT, PNG, JPG ([Regressions](docs/task14b/regressions.md)) |
| **Regression & Security Suites** | **133** Task 14A tests + **36** standalone + **13/13** live auth checks + **8** post-closure auth/ops tests + **2** desktop-only policy tests | Overlapping suites reported separately; Redis/Neo4j/PG recovery verified post-restart ([Platform](docs/task14a/platform.md) &middot; [Auth](docs/task14b/auth-security.md)) |

---

## Complete Technology Inventory

<details>
<summary><strong>Categorized Stack from Repository Manifests (Click to Expand)</strong></summary>

| Category | Technologies & Verified Versions |
| --- | --- |
| **Frontend & UI** | [Next.js](https://nextjs.org/) `16.5.0`, [React](https://react.dev/) `19.2.4`, TypeScript `^5`, Tailwind CSS `^4`, `framer-motion` `^12.42.2`, `gsap` `^3.15.0`, `lucide-react` `^1.25.0`, `next-themes` `^0.4.6`, `libphonenumber-js` `1.13.17`, `livekit-client` `2.26.2` |
| **Backend & API** | Python `3.12`, [FastAPI](https://fastapi.tiangolo.com/) `0.165.1`, Starlette `1.10.0`, Uvicorn `0.32.1`/`0.34.0`, Pydantic `2.14.4`, `pydantic-settings` `2.7.0`, `httpx` `0.28.1`, `structlog` `24.4.0`, `psycopg[binary,pool]` `>=3.2,<4`, SQLAlchemy `>=2.0.35`, `asyncpg` |
| **Auth & Governance** | [WorkOS](https://workos.com/) (B2B SSO & B2C Evaluation), `PyJWT[crypto]` `>=2.10,<3`, PostgreSQL Row-Level Security (RLS) |
| **LLMs & Inference** | Google Gemini (`google-genai`), Groq (`groq`), OpenRouter, Amazon Bedrock *(configured providers; Groq/OpenRouter live keys pending rotation)* |
| **Agent Orchestration** | [LangGraph](https://github.com/langchain-ai/langgraph) `0.2.45` (Maintenance), `langchain-core` `0.3.86`, bounded 4-step workflow state machine |
| **Embeddings & Retrieval** | `pgvector`, `rank-bm25` `>=0.2.2`, `numpy` `>=1.26.0`, pinned local MiniLM encoder & cross-encoder (ONNX) |
| **Document Processing & OCR** | [Docling](https://github.com/docling-project/docling) `docling-slim` `2.155.0`, `pdfplumber` `0.11.11`, `pypdfium2` `5.15.2`, `rapidocr-onnxruntime` `1.4.4`, `opencv-python-headless`, `Pillow`, `defusedxml`, `pypdf`, `python-docx` |
| **Knowledge Graph** | [Neo4j](https://neo4j.com/) `5.26-community` (Python driver `5.28.2`), [Graphify](https://github.com/Graphify-AI) `graphifyy` `0.9.125` |
| **Databases & Caching** | [PostgreSQL 18](https://www.postgresql.org/) (`pgvector/pgvector:pg18`) / [Supabase](https://supabase.com/), [Redis](https://redis.io/) `7.4.11-alpine` (`redis>=5,<9`), `boto3` `>=1.36,<2` (S3 / Cloudflare R2) |
| **Real-Time Voice & RTC** | [LiveKit](https://livekit.io/) Server `v1.13.9`, `livekit-agents[deepgram,elevenlabs,silero]` `1.4.6`, Deepgram `nova-3`, ElevenLabs `eleven_flash_v2_5`, `faster-whisper` `1.2.1` |
| **Enterprise Metadata** | [OpenMetadata](https://open-metadata.org/) `2.0.10` *(optional)*, Elasticsearch `9.3.0`, ClickHouse *(test fixture)* |
| **External Integrations** | [Model Context Protocol](https://modelcontextprotocol.io/) `mcp==1.30.0`, GitHub App OAuth, Google Drive OAuth, SMTP |
| **Infrastructure & Networking** | Docker Compose, Caddy `2.9.1-alpine` *(proposed Linux VM TLS)*, Nginx Unprivileged `1.28-alpine`, Vercel *(frontend)* |
| **Observability** | OpenTelemetry `1.45.3`, Prometheus `v3.5.0`, Grafana `12.1.1`, Tempo `2.9.0`, Loki `3.5.3` |
| **Security & Testing** | Trivy, CycloneDX SBOMs, `k6`, `pytest` (`9.2.0`/`8.3.4`), `respx`, Playwright & axe-core |

</details>

---

## Repository Structure and Developer Experience

```text
Athleia.ai/
├── client/                     # Next.js 16.5 App Router frontend (public site, auth, workspace)
├── gateway/                    # FastAPI API Gateway, Authority policy, proxy, metrics
├── services/                   # Standalone & companion Python services
│   ├── Ingestion-service/      # Upload admission & parsing pipeline
│   ├── assistant-service/      # Workforce Copilot & LLM routing
│   ├── compliance-service/     # Compliance service
│   ├── data-intelligence-service/ # Optional OpenMetadata adapter
│   ├── knowledge-service/      # Knowledge & Neo4j Graph service
│   ├── maintenance-service/    # Maintenance & LangGraph service
│   ├── mcp-service/            # Isolated MCP Streamable HTTP companion
│   ├── reasoning-service/      # Grounded reasoning & evaluation
│   ├── retrievel-service/      # Hybrid retrieval service
│   └── voice-service/          # LiveKit / Deepgram / ElevenLabs / Silero voice agent
├── shared/                     # Shared authoritative domain packages
│   ├── auth/                   # WorkOS dual-realm auth, RBAC, desktop-only policy
│   ├── integrations/           # GitHub/Drive OAuth, MCP grants, OpenMetadata adapter logic
│   ├── knowledge/              # Retrieval, ingestion, parsers, embeddings, graph, chat
│   ├── operations/             # Canonical maintenance, telemetry & compliance routers
│   └── workspace_services/     # Issues, notifications, voice RTC & delivery
├── database/migrations/        # 23 PostgreSQL + pgvector migrations & rollback scripts
├── infra/                      # Docker Compose profiles, Caddy/Nginx configs, k6 & rollout scripts
├── tests/                      # 51+ test suites (foundation, desktop policy, release benchmarks)
└── docs/                       # Architecture specs, ERDs, and Task 03–14B / 13B / 13C.1 reports
```

### Local Setup & Verification Commands

```powershell
# 1. Start core local backing stores (PostgreSQL + pgvector, Redis, Neo4j)
docker compose -f infra/compose.yml up -d
# Optional profiles: -f infra/compose.voice.yml (Voice) | -f infra/compose.data-intelligence.yml --profile data-intelligence

# 2. Apply database migrations & launch all local Python services
python database/release_migrate.py
python run_services.py

# 3. Start the Next.js frontend
cd client && npm install && npm run dev

# 4. Run core verification suites
pytest tests/test_desktop_only_policy.py tests/test_workos_auth.py tests/foundation/test_inline_auth.py -q
```

**Troubleshooting Notes:**
- *Port conflicts or duplicate gateways:* `run_services.py` checks listening ports before launching; stop any stale local service processes if a port is already bound.
- *Maintenance LangGraph dependency:* Pinned to `langgraph==0.2.45` and `langchain-core==0.3.86` in `services/maintenance-service/pyproject.toml`.
- *Docker resource pressure:* Co-locating OpenMetadata + Elasticsearch requires ~4.1 GiB dedicated RAM; leave `--profile data-intelligence` off when running core capacity tests on constrained hosts.
- *Missing external provider keys:* Local synthetic fixtures run without live GitHub/Drive OAuth or SMTP credentials; copy `infra/.env.staging.example` when configuring remote staging.

---

## Technical Documentation Index

| Area | Primary Documents |
| --- | --- |
| **Architecture & Specs** | [Architecture & Design Specs](docs/arch-and-design-sepcs.md) &middot; [API Contracts](docs/api-data-contarct-specs.md) &middot; [Security Specs](docs/security-specs.md) &middot; [Service Ownership](docs/task11b/README.md) |
| **Database & Schema** | [Database Overview](docs/database/README.md) &middot; [Master ERD](docs/database/master-erd.md) &middot; [Data Dictionary](docs/database/dictionary.md) &middot; [Workload Benchmarks](docs/database/verification.md) |
| **Core Features** | [Graph & Neo4j](docs/task08/README.md) &middot; [Operations & C-MAPSS](docs/task09/README.md) &middot; [Integrations & MCP](docs/task10/README.md) &middot; [Voice Verification](docs/task11/verification.md) |
| **Data Intelligence** | [OpenMetadata Integration](docs/task14/README.md) &middot; [Data Intelligence Verification](docs/task14/verification.md) |
| **Capacity, Security & Readiness** | [Task 14B Closure](docs/task14b/README.md) &middot; [Auth Security Audit](docs/task14b/auth-security.md) &middot; [SBOM Security](docs/task14b/security.md) &middot; [Task 13B Managed Readiness](docs/task13b/README.md) &middot; [Task 13C.1 Cost-Optimized Staging](docs/task13c1/README.md) &middot; [Desktop-Only Policy](docs/desktop-only-policy.md) |

---

## Project Maturity and Release Status

- **Current Status:** **Staging Candidate — NO-GO for Public Production Release** (`docs/task14b/README.md`, `docs/task13b/README.md`).
- **Implemented & Locally Verified:** Dual-realm WorkOS auth structure, desktop-only enforcement, Gateway policy engine, 23 SQL migrations with RLS, hybrid retrieval, isolated parser corpus, Neo4j graph projection, local LiveKit voice turn, and 6 matched 40 RPS local runs.
- **Experimental / Advisory Only:** Predictive maintenance anomaly detection and RUL models (NASA C-MAPSS offline benchmarks only), preview Console routes (`investigations`), and optional OpenMetadata co-location.
- **Pending Production Gates:** Dedicated remote staging provisioning, 30-minute and 2-hour sustained 40 RPS soaks from a separate load generator, live WorkOS/GitHub/Google Drive/SMTP staging verification, commercial ElevenLabs/Deepgram voice rights, and upstream container advisory closure. *10,000-user production capacity and formal security certifications are not claimed.*

---

## Creator & Recognition

**Musa Qureshi**  
*Creator & Lead Engineer, Axios AI*

<p>
  <a href="https://qureshimusa.vercel.app/"><img src="docs/assets/buttons/portfolio.svg" alt="Portfolio" width="128" height="36" /></a>&nbsp;
  <a href="https://linkedin.com/in/musaqureshi"><img src="docs/assets/buttons/linkedin.svg" alt="LinkedIn" width="128" height="36" /></a>&nbsp;
  <a href="mailto:musaqureshi0000@gmail.com"><img src="docs/assets/buttons/email.svg" alt="Email" width="128" height="36" /></a>&nbsp;
  <a href="https://axiosia.xzy"><img src="docs/assets/buttons/website.svg" alt="Website" width="128" height="36" /></a>&nbsp;
  <a href="https://main.d3eih13i37l72p.amplifyapp.com/"><img src="docs/assets/buttons/live-app.svg" alt="Live App" width="128" height="36" /></a>&nbsp;
  <a href="https://www.loom.com/share/de01322c54414b258f5ba9fececebea8"><img src="docs/assets/buttons/demo-video.svg" alt="Demo Video" width="128" height="36" /></a>
</p>

### Recognition

| Competition | Achievement |
| --- | --- |
| The Startup Shutdown | **Winner** |
| OregonHack *(International, 700+ projects)* | **Winner** (Top 10) |
| BuildX '26 &times; IIT Kharagpur | **Grand Finalist** |
| Telegraph Hackathon | Finalist |
| ET AI Hackathon 2.0 | Participant |
