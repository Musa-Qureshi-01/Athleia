# TASK-13C.1: Credentials, Provisioning Runbook & Staging Acceptance

## 1. Provider Dashboard Links & Credential Classification

**Never print or commit secret values.** Manage all secrets via `/run/axios-secrets/` on the Linux host and Vercel/Supabase project settings.

| Category | Provider / Component | Dashboard URL | Required Environment Variables |
| --- | --- | --- | --- |
| **Available Locally** | **Supabase (DB & Auth)** | https://supabase.com/dashboard | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `AXIOS_RUNTIME_DSN`, `AXIOS_MIGRATION_DSN` *(create separate staging project before deploy)* |
| **Available Locally** | **WorkOS (B2B & B2C)** | https://dashboard.workos.com | `WORKOS_ORGANIZATIONAL_CLIENT_ID`, `WORKOS_ORGANIZATIONAL_API_KEY`, `WORKOS_EVOLUTION_CLIENT_ID`, `WORKOS_EVOLUTION_API_KEY`, `WORKOS_REDIRECT_URI` |
| **Available Locally** | **LLM Providers** | https://aistudio.google.com / https://console.groq.com / https://openrouter.ai / https://console.aws.amazon.com/bedrock | `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `AMAZON_BEDROCK_API_KEY` |
| **Available Locally** | **Voice (STT/TTS/RTC)** | https://console.deepgram.com / https://elevenlabs.io/app | `DEEPGRAM_API_KEY`, `DEEPGRAM_STT_MODEL`, `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`, `ELEVENLABS_TTS_MODEL` *(confirm commercial production tiers)* |
| **Missing (Required)** | **Private Object Storage** | https://dash.cloudflare.com (R2) or https://s3.console.aws.amazon.com | `AXIOS_OBJECT_BACKEND=s3`, `AXIOS_OBJECT_BUCKET`, S3/R2 endpoint, region, access key ID & secret |
| **Missing (Required)** | **GitHub OAuth** | https://github.com/settings/developers | `AXIOS_CONNECT_GITHUB_CLIENT_ID`, `AXIOS_CONNECT_GITHUB_CLIENT_SECRET` |
| **Missing (Required)** | **Google Drive OAuth** | https://console.cloud.google.com/apis/credentials | `AXIOS_CONNECT_GOOGLE_CLIENT_ID`, `AXIOS_CONNECT_GOOGLE_CLIENT_SECRET` |
| **Missing (Required)** | **SMTP Delivery** | Transactional email provider dashboard (Postmark/SES/Resend) | `AXIOS_SMTP_HOST`, `AXIOS_SMTP_PORT`, `AXIOS_SMTP_USER`, `AXIOS_SMTP_PASSWORD` |
| **Missing (Required)** | **HTTPS Origins & TLS** | https://vercel.com/dashboard + DNS provider | `AXIOS_PUBLIC_HOST`, `AXIOS_ACME_EMAIL`, `AXIOS_CONSOLE_ORIGINS`, `WORKOS_REDIRECT_URI` (HTTPS only) |
| **Internally Generated** | **Service & Runtime Secrets** | Generated on host (`openssl rand -hex 32`) | `JWT_SECRET_KEY`, `EVOLUTION_JWT_SECRET_KEY`, `AXIOS_OPERATOR_KEY`, `AXIOS_SERVICE_KEY_*`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `redis-password`, `grafana-password` |
| **Optional Integrations** | **Neo4j & OpenMetadata** | Self-hosted via `--profile graph` / `--profile data-intelligence` | `AXIOS_NEO4J_PASSWORD`, `AXIOS_METADATA_SERVICE_URL`, `AXIOS_SERVICE_KEY_METADATA`, `AXIOS_OM_DB_PASSWORD`, `AXIOS_OM_FERNET_KEY` |

---

## 2. Sequential Provisioning & Deployment Runbook

> [!CAUTION]
> Do **not** provision paid resources, deploy publicly, or run against production databases without explicit approval.

1. **Provision Separate Staging Dependencies:**
   - Create an isolated Supabase staging project and private S3/R2 bucket.
   - Register staging HTTPS callback URLs in WorkOS, GitHub OAuth, and Google Cloud OAuth.
   - Point DNS `A`/`AAAA` record for `AXIOS_PUBLIC_HOST` to the Linux VM public IP.
2. **Harden the Linux Host (Ubuntu 24.04 LTS):**
   - Install Docker Engine + Compose v2 plugin and `ufw`.
   - Enable UFW: deny incoming by default; allow `22/tcp`, `80/tcp`, `443/tcp`, `443/udp` (plus `7881/tcp` and `50000:50100/udp` only if `--profile voice` is enabled).
3. **Generate Internal Secrets & Populate Env Files (Zero Manual Editing Where Automated):**
   ```bash
   sudo mkdir -p /run/axios-secrets && sudo chmod 700 /run/axios-secrets
   openssl rand -hex 32 | sudo tee /run/axios-secrets/redis-password >/dev/null
   openssl rand -hex 32 | sudo tee /run/axios-secrets/metrics-operator >/dev/null
   openssl rand -hex 24 | sudo tee /run/axios-secrets/grafana-password >/dev/null
   sudo chmod 600 /run/axios-secrets/*
   ```
   - Populate `/run/axios-secrets/gateway.env` from [`infra/.env.staging.example`](../../infra/.env.staging.example) and `/run/axios-secrets/release.env` from [`infra/release/production.env.example`](../../infra/release/production.env.example) with approved `@sha256:` image digests.
4. **Run Database Migrations Safely:**
   - Execute schema migrations using `AXIOS_MIGRATION_DSN` from an operator session; verify `axios_runtime` (`AXIOS_RUNTIME_DSN`) holds only least-privilege runtime permissions (`RESTRICTED_LOGIN_SQL`) and RLS is active.
5. **Deploy & Verify:**
   - Run `bash infra/release/rollout.sh axios-staging /run/axios-secrets/candidate.env /run/axios-secrets/previous.env` (or layered `compose.linux-vm.yml` command for TLS + self-hosted Redis).
   - Verify `https://$AXIOS_PUBLIC_HOST/api/v1/...`, confirm `/metrics` and `/__gateway` return `404` publicly, and run Task 14B.1 auth checks (`AUTH-01`..`AUTH-05`, 401/403 enforcement).

---

## 3. Remote Staging Acceptance & Open Security Gates

- **Separate Load Generator Requirement:** Execute `k6` (`infra/release/capacity.k6.js`) from a **separate** 2 vCPU / 4 GiB VM against `https://$AXIOS_PUBLIC_HOST` so load generation never competes with SUT CPU/RAM.
- **Staged Benchmarks & Soaks:**
  1. Matched **40 RPS** short-runs (`disabled`, `idle`, and `active` metadata sync) — must match local `0` drops, `0` unexpected 5xx, `P95 <= 550ms`.
  2. **30-minute** and **2-hour** sustained **40 RPS** soaks — verify stable memory, bounded queues, and healthy `AXIOS_DB_POOL_MAX=12` behavior.
  3. **60 RPS -> 100 RPS Escalation** — execute **only** after 40 RPS soaks pass; required before claiming 10,000-user production readiness.
  4. **Isolated Live-Provider Checks** — separately validate WorkOS login, GitHub/Google Drive OAuth refresh/revocation, SMTP retries, and LiveKit/Deepgram/ElevenLabs latency.
- **Unresolved Security & Verification Requirements:**
  - All remaining container SBOM advisories in [`docs/task14b/security.md`](../task14b/security.md) remain **release blockers** until patched or granted explicit, time-limited human approval without weakening `.github/workflows/release-quality.yml`.
  - Managed-infrastructure backup/PITR restore drills and commercial voice/AI tier confirmations remain required before production cutover.
