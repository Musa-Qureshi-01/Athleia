# TASK-13B: Remote Staging Acceptance and Security Closure Plan

This plan defines the verification sequence required on dedicated remote staging before any production promotion, along with the security acceptance process for container SBOM advisories.

---

## 1. Remote Staging Pre-Flight Checklist

Before starting load or soak tests on remote staging:
- Verify all backend services and the isolated OpenMetadata stack report `HTTP 200` on `/health`.
- Confirm **separate load generator** placement (dedicated VM/runner outside the application/database cluster) so load generation does not contend with SUT CPU/RAM.
- Validate fresh OpenMetadata synchronization JWT/service credentials (`AXIOS_SERVICE_KEY_METADATA`) and restricted `axios_runtime` DB credentials (`AXIOS_DB_POOL_MAX=12`).
- Confirm private JWT signing keys, generated test tokens, and `.env` files remain outside version control (`.gitignore` enforced).
- Verify Task 14B.1 auth checks (`AUTH-01`..`AUTH-05`, 401/403 enforcement, B2B/B2C separation) against the staging HTTPS endpoint.

---

## 2. Staged Capacity & Soak Execution Plan

Synthetic capacity baselines must be measured **separately** from live external-provider workloads (LLM, Deepgram, ElevenLabs) so external rate limits do not mask platform regressions.

| Stage | Target Rate | Duration | Metadata Sync State | Pass Criteria |
| --- | --- | --- | --- | --- |
| **1. Matched Baseline** | 40 RPS | Short-run (matching local baseline) | `disabled`, `idle`, `active` | Zero drops, zero unexpected 5xx, `P95 <= 550ms`, event loop `P95 < 5ms`. |
| **2. Medium Soak** | 40 RPS | 30 minutes | `active` | Stable RSS/heap (no unbounded memory growth), queue depth bounded, zero connection-pool exhaustion. |
| **3. Extended Soak** | 40 RPS | 2 hours | `active` | Sustained latency/error budgets across full 2h window; clean post-test DB/Redis health. |
| **4. Escalation (Conditional)** | 60 RPS -> 100 RPS | Short-run + 30m soak | `active` | Execute **only** after Stages 1–3 pass and capacity headroom supports target concurrency. |
| **5. Live-Provider Suite** | Controlled concurrency | Bounded smoke/soak | `idle` / `active` | Separately measures WorkOS, GitHub/Drive sync, SMTP delivery/retries, and LiveKit/Deepgram/ElevenLabs latency. |

---

## 3. Container & SBOM Security Acceptance

- **CI Gate Integrity:** Never suppress findings or weaken `.github/workflows/release-quality.yml` security gates.
- **Triage & Hardening:** Review all 13 SBOMs documented in [`docs/task14b/security.md`](../task14b/security.md). Separate first-party runtime findings from upstream base-image and test-only findings.
- **Remediation First:** Apply available package patches and evaluate hardened/minimal runtime base images (maintaining non-root, read-only container guarantees from [`infra/compose.release.yml`](../../infra/compose.release.yml)).
- **Time-Limited Exception Proposals:** Where no upstream fix exists, document reachability/exploitability evidence, compensating controls (network isolation, read-only FS, non-root execution), and a fixed expiration/review date for **explicit human security approval** prior to production release.
