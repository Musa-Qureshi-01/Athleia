# TASK-13B: Managed Infrastructure and Production Provider Readiness

**Assessment Verdict: NO-GO for Public Production Release** (Ready for Dedicated Remote Staging Provisioning)

This directory documents the infrastructure architecture, managed service audit, external provider readiness, monthly cost estimates, staging acceptance plan, and remaining release blockers for **Axios**. All Task 14B local runtime, capacity, and security improvements have been preserved under the feature freeze.

---

## 1. Local Closure Status (Task 14B & 14B.1)

| Verification Area | Status | Evidence |
| --- | --- | --- |
| **Maintenance Service Dependencies** | **Closed** | Pinned `langgraph==0.2.45` and `langchain-core==0.3.86` in [`services/maintenance-service/pyproject.toml`](../../services/maintenance-service/pyproject.toml#L19-L20); installed `langgraph-checkpoint==2.1.2` and `langgraph-sdk==0.1.74` into `.venv-task03`. |
| **Service Health Endpoints** | **Closed** | Port `8007` (Maintenance) and ports `8001, 8002, 8003, 8005, 8006, 8008, 8010` all return `HTTP 200` on `/health`. |
| **Maintenance & Auth Regression** | **Closed** | `.venv-task03\Scripts\python.exe -m pytest tests/foundation/test_operations.py tests/test_workos_auth.py tests/foundation/test_inline_auth.py -q` passed (`8 passed, 1 warning in 17.89s`). |
| **Task 14B.1 Auth Security** | **Closed** | Remediated 5 client-side identity/route guards (`AUTH-01`..`AUTH-05`); `13/13` live verification checks passed against `http://localhost:8000`. See [`docs/task14b/auth-security.md`](../task14b/auth-security.md). |
| **40 RPS Short-Run Baseline** | **Preserved** | Six isolated 40 RPS runs (`39.78–39.92 RPS`, `0` drops, `0` unexpected errors, `P95=416.2–513.6ms`, `loop.p95=1.34–1.98ms`). See [`docs/task14b/capacity.md`](../task14b/capacity.md). |

---

## 2. Deliverables Index

- **Infrastructure, Topology & Cost Estimates:** [`docs/task13b/infrastructure.md`](./infrastructure.md)
- **External Providers & Missing Credentials Checklist:** [`docs/task13b/providers-and-credentials.md`](./providers-and-credentials.md)
- **Remote Staging Acceptance & Security Plan:** [`docs/task13b/staging-acceptance.md`](./staging-acceptance.md)
- **Staging Environment Template:** [`infra/.env.staging.example`](../../infra/.env.staging.example)

---

## 3. Remaining Release Blockers (NO-GO Criteria)

Public production deployment remains **blocked** until all of the following gates are satisfied:

1. **Remote Staging Infrastructure Provisioning:** Dedicated managed staging database (isolated from production), TLS Redis, Neo4j, private S3/R2 object storage, and isolated OpenMetadata + Elasticsearch cluster must be provisioned and validated.
2. **Missing Production/Staging Credentials:** OAuth credentials (`AXIOS_CONNECT_GITHUB_*`, `AXIOS_CONNECT_GOOGLE_*`), SMTP delivery credentials (`AXIOS_SMTP_*`), S3/R2 object storage credentials (`AXIOS_OBJECT_BACKEND=s3`), internal service keys (`AXIOS_OPERATOR_KEY`, `AXIOS_SERVICE_KEY_*`), OpenMetadata adapter credentials (`AXIOS_METADATA_SERVICE_URL`, `AXIOS_SERVICE_KEY_METADATA`), and HTTPS `WORKOS_REDIRECT_URI` / `AXIOS_CONSOLE_ORIGINS` must be populated from secret management.
3. **Sustained Capacity & Soak Validation:** Remote 40 RPS matched benchmarks (`disabled`, `idle`, `active` metadata sync) plus 30-minute and 2-hour sustained soak tests (and conditional 60/100 RPS escalation) have not yet executed against remote staging hardware.
4. **SBOM Security Closure:** Remaining upstream container advisories across the 13 SBOMs documented in [`docs/task14b/security.md`](../task14b/security.md) require either upstream patched base images or explicit, time-limited security exception approvals without weakening `.github/workflows/release-quality.yml`.
