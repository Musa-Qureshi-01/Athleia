# TASK-13C.1: Linux Docker Compose Deployment Topology & Engineering

## 1. Layered Compose Architecture

Rather than duplicating hardened definitions, the Linux deployment layers [`infra/compose.linux-vm.yml`](../../infra/compose.linux-vm.yml) on top of the existing release, observability, and optional Data Intelligence manifests:

```bash
# Tier 1 (Minimum-Cost Beta): Core Gateway, Edge, Caddy TLS, Self-Hosted Redis
docker compose \
  -f infra/compose.release.yml \
  -f infra/compose.linux-vm.yml \
  --env-file /run/axios-secrets/release.env \
  up -d

# Tier 2 (Staging + Observability + Optional Voice/Graph)
docker compose \
  -f infra/compose.release.yml \
  -f infra/compose.linux-vm.yml \
  -f infra/compose.observability.yml \
  --profile voice --profile graph \
  --env-file /run/axios-secrets/release.env \
  up -d

# Optional Independent OpenMetadata Node (separate host or dedicated VM)
docker compose \
  -f infra/compose.data-intelligence.yml \
  --profile data-intelligence \
  --env-file /run/axios-secrets/data-intelligence.env \
  up -d
```

---

## 2. Network Isolation & Public Exposure Controls

| Network | `internal: true` | Attached Services | Purpose |
| --- | --- | --- | --- |
| **`ingress`** | No | `tls-proxy` (Caddy), `edge` (Nginx), `grafana` (localhost only) | Only `tls-proxy` binds public ports `80/tcp`, `443/tcp`, `443/udp`. |
| **`app`** | **Yes** | `edge`, `gateway`, `console`, `redis`, `neo4j`, `livekit`, `voice-agent`, observability | Completely isolated from internet routing; prevents lateral external access. |
| **`egress`** | No | `gateway`, `livekit`, `voice-agent` | Controlled outbound access to Supabase, WorkOS, S3/R2, Deepgram, ElevenLabs, and LLM APIs. |

### Public Internet Access Rules
- **Firewall (UFW / Security Group):** Allow inbound `22/tcp` (SSH via VPN/allowlisted IP only), `80/tcp` + `443/tcp` + `443/udp` (Caddy HTTPS/HTTP3), and only when `--profile voice` is active: `7881/tcp` + `50000-50100/udp` (LiveKit WebRTC media).
- **Blocked at TLS & Edge Boundary:**
  - [`infra/release/Caddyfile.example`](../../infra/release/Caddyfile.example) returns `404` on `/metrics*`, `/__gateway*`, `/readyz`, and `/healthz` from public requests.
  - [`infra/release/edge.conf`](../../infra/release/edge.conf) blocks `/__gateway`, `/api/v1/voice/rtc/*/turn`, and `/api/v1/integrations/mcp/dispatch`, strips `X-Forwarded-Proto`/`traceparent`/`tracestate`/`baggage`, and injects CSP + security headers.
  - **Admin & Internal Services Inaccessible:** Grafana (`127.0.0.1:3300`), Edge (`127.0.0.1:8080`), LiveKit API (`127.0.0.1:7880`), Redis, Neo4j, Prometheus, Tempo, Loki, and OpenMetadata are never exposed on `0.0.0.0`. Access Grafana via SSH tunnel (`ssh -L 3300:127.0.0.1:3300`).

---

## 3. Hardening, Secrets, Volumes & Resource Limits

- **Container Hardening:** Inherited from `infra/compose.release.yml`: `read_only: true`, `cap_drop: [ALL]`, `security_opt: [no-new-privileges:true]`, `pids_limit: 192`, non-root `USER 65532:65532` in [`infra/Dockerfile.api`](../../infra/Dockerfile.api), and bounded `tmpfs` mounts.
- **Secrets Management:** Store environment files and Docker secret files under `/run/axios-secrets/` (root-owned `0600`, never committed to Git). Required secret files: `gateway.env`, `release.env`, `redis-password`, `metrics-operator`, `grafana-password`.
- **Persistent Volumes:** `caddy-data` (TLS certs), `caddy-config`, `redis-data` (AOF), `graph-data` (Neo4j), `prometheus-data`, `tempo-data`, `loki-data`, `grafana-data`.
- **Resource Limits:** Explicit `cpus` and `mem_limit` on every service (`gateway`: 2 vCPU / 2 GiB; `console`: 2 vCPU / 1 GiB; `edge`: 1 vCPU / 128 MiB; `tls-proxy`: 0.5 vCPU / 128 MiB; `redis`: 0.5 vCPU / 256 MiB; `neo4j`: 1 vCPU / 1 GiB; `livekit` + `voice-agent`: 1 vCPU / 512 MiB each).

---

## 4. CI Gates, Rollback, and Database Migration Safeguards

- **CI Security Gates:** Keep `.github/workflows/release-quality.yml` intact. Do not bypass SBOM scans or `scan-images.sh`.
- **Zero-Downtime Rollout & Automatic Rollback:** Use [`infra/release/rollout.sh`](../../infra/release/rollout.sh), which requires `sha256:` pinned image digests for `gateway` and `console`, scales `gateway=2`, waits for `/readyz` health checks, and automatically rolls back to `previous.env` if health gates fail.
- **Database Migration Safeguards:**
  - Application containers use restricted `AXIOS_RUNTIME_DSN` (`axios_runtime` role, `AXIOS_DB_POOL_MAX=12`).
  - Schema migrations run **only** as an explicit pre-deploy step from a trusted operator shell using `AXIOS_MIGRATION_DSN`, never inside runtime containers, and must remain backward-compatible with `N-1` images during rollback windows.
