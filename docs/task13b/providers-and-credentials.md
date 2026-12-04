# TASK-13B: External Provider Readiness and Credentials Checklist

This document audits all external identity, connector, messaging, voice, and AI providers configured in local `.env` files versus what is required for remote staging and production. **No secret values are stored or printed in repository documentation.** Use [`infra/.env.staging.example`](../../infra/.env.staging.example) as the canonical non-secret template.

---

## 1. Provider Readiness Audit

| Provider / Category | Local Status | Staging / Production Gap & Action Required |
| --- | --- | --- |
| **WorkOS (B2B & B2C)** | Configured locally (`WORKOS_*` org + evolution keys, `JWT_SECRET_KEY`, `EVOLUTION_JWT_SECRET_KEY`). | Register HTTPS `WORKOS_REDIRECT_URI` and `AXIOS_CONSOLE_ORIGINS` per environment; enforce B2B/B2C separation and active org membership checks on every callback. |
| **GitHub OAuth Connector** | **Missing** in local env. | Create staging and production GitHub OAuth Apps; populate `AXIOS_CONNECT_GITHUB_CLIENT_ID` and `AXIOS_CONNECT_GITHUB_CLIENT_SECRET`; verify token refresh and revocation callbacks. |
| **Google Drive OAuth Connector** | **Missing** in local env. | Configure Google Cloud OAuth consent screen & restricted Drive scopes; populate `AXIOS_CONNECT_GOOGLE_CLIENT_ID` and `AXIOS_CONNECT_GOOGLE_CLIENT_SECRET`; verify refresh/revocation. |
| **SMTP Notification Delivery** | **Missing** in local env. | Provision transactional SMTP provider (SPF/DKIM/DMARC verified); populate `AXIOS_SMTP_HOST`, `AXIOS_SMTP_PORT`, `AXIOS_SMTP_USER`, `AXIOS_SMTP_PASSWORD`, and sender address; test retry behavior. |
| **LiveKit / Deepgram / ElevenLabs** | Configured in `services/voice-service/.env` (`LIVEKIT_*`, `DEEPGRAM_*`, `ELEVENLABS_*`). | Confirm commercial production licensing, concurrency quotas, and separate staging vs. production API keys for Deepgram STT and ElevenLabs TTS. |
| **LLM Providers** | Configured in `.env` (`GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `AMAZON_BEDROCK_API_KEY`). | Enforce per-environment rate limits, billing alerts, and separate staging/production keys in secret manager. |
| **Supabase & Postgres** | Configured locally (`SUPABASE_*`, `*_DATABASE_URL`, `AXIOS_RUNTIME_DSN`, `AXIOS_MIGRATION_DSN`). | Provision separate staging Supabase/Postgres project; never reuse production credentials in staging. |

---

## 2. Missing Credentials & Configuration Checklist

Populate the following variables in the remote secret manager (referencing [`infra/.env.staging.example`](../../infra/.env.staging.example)) prior to staging deployment:

- [ ] **Object Storage:** `AXIOS_OBJECT_BACKEND=s3` plus S3/R2 bucket name, region/endpoint, access key ID, and secret access key (`AWS_*` / R2 credentials).
- [ ] **GitHub OAuth:** `AXIOS_CONNECT_GITHUB_CLIENT_ID`, `AXIOS_CONNECT_GITHUB_CLIENT_SECRET`
- [ ] **Google Drive OAuth:** `AXIOS_CONNECT_GOOGLE_CLIENT_ID`, `AXIOS_CONNECT_GOOGLE_CLIENT_SECRET`
- [ ] **SMTP:** `AXIOS_SMTP_HOST`, `AXIOS_SMTP_PORT`, `AXIOS_SMTP_USER`, `AXIOS_SMTP_PASSWORD`
- [ ] **OpenMetadata Adapter:** `AXIOS_METADATA_SERVICE_URL`, `AXIOS_SERVICE_KEY_METADATA`
- [ ] **Internal Service & Operator Keys:** `AXIOS_OPERATOR_KEY` and all remaining `AXIOS_SERVICE_KEY_*` secrets (distinct from `AXIOS_SERVICE_KEY_VOICE`)
- [ ] **Neo4j:** `AXIOS_NEO4J_*` (URI, username, password for dedicated staging instance)
- [ ] **HTTPS Origins & Redirects:** `WORKOS_REDIRECT_URI`, `AXIOS_CONSOLE_ORIGINS` (strict HTTPS allowlist, no localhost/wildcard origins in staging or production)

---

## 3. Manual Configuration Steps Required

1. **WorkOS Dashboard:** Add exact staging and production HTTPS callback URLs, logout redirects, and verify B2B organization membership enforcement and B2C realm isolation.
2. **GitHub & Google OAuth Consents:** Register staging/production callback URLs, request minimum required read/sync scopes, and verify user-initiated revocation invalidates stored tokens.
3. **DNS & Email Authentication:** Configure SPF, DKIM, and DMARC records for the SMTP sending domain before enabling notification retries in staging.
4. **Voice Commercial Licensing:** Confirm production commercial terms and concurrent session limits with Deepgram, ElevenLabs, and LiveKit Cloud (or self-hosted LiveKit cluster).
