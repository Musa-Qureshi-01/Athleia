#!/usr/bin/env bash
# Tier 1 auth-only staging bootstrap for an Ubuntu 24.04 VM.
# Usage (on the VM, from the repo root):
#   sudo install -d -m 700 /run/axios-secrets
#   sudo $EDITOR /run/axios-secrets/inputs.env     # see infra/staging-inputs.example below
#   sudo bash infra/staging-bootstrap.sh
# Starts ONLY: Caddy TLS, Nginx edge, gateway, console, self-hosted Redis.
# No graph / voice / data-intelligence profiles. Never prints secret values.
set -euo pipefail

SECRETS=/run/axios-secrets
INPUTS=$SECRETS/inputs.env
ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
PROJECT=axios-staging
[[ $EUID == 0 ]] || { echo "Run as root (sudo)." >&2; exit 1; }
[[ -f $INPUTS ]] || { cat >&2 <<'MSG'
Missing /run/axios-secrets/inputs.env (chmod 600). Required keys:
  VERCEL_URL=https://<vercel-domain>
  PUBLIC_HOST=api.<domain>            # DNS A record must already point to this VM
  ACME_EMAIL=<email>
  AXIOS_MIGRATION_DSN=...             # separate STAGING project, migration role
  AXIOS_RUNTIME_DSN=...               # restricted axios_runtime role
  WORKOS_ORGANIZATIONAL_CLIENT_ID= WORKOS_ORGANIZATIONAL_API_KEY=
  WORKOS_EVOLUTION_CLIENT_ID=      WORKOS_EVOLUTION_API_KEY=
MSG
  exit 1; }
chmod 600 "$INPUTS"
set -a; . "$INPUTS"; set +a

for v in VERCEL_URL PUBLIC_HOST ACME_EMAIL AXIOS_MIGRATION_DSN AXIOS_RUNTIME_DSN \
         WORKOS_ORGANIZATIONAL_CLIENT_ID WORKOS_ORGANIZATIONAL_API_KEY \
         WORKOS_EVOLUTION_CLIENT_ID WORKOS_EVOLUTION_API_KEY; do
  val=${!v:-}
  [[ -n $val ]] || { echo "Missing $v in inputs.env" >&2; exit 1; }
  [[ $val != *\'* && $val != *$'\n'* ]] || { echo "$v must not contain quotes or newlines" >&2; exit 1; }
done
[[ $VERCEL_URL == https://* && $VERCEL_URL != */ ]] || { echo "VERCEL_URL must be https://host without trailing slash" >&2; exit 1; }
[[ $PUBLIC_HOST != *://* && $PUBLIC_HOST != */* ]] || { echo "PUBLIC_HOST must be a bare hostname" >&2; exit 1; }
[[ $AXIOS_MIGRATION_DSN != "$AXIOS_RUNTIME_DSN" ]] || { echo "Migration and runtime DSNs must differ" >&2; exit 1; }

echo "== 1/6 Host hardening (UFW, Docker) =="
export DEBIAN_FRONTEND=noninteractive
command -v ufw >/dev/null || apt-get install -y -qq ufw
if ! command -v docker >/dev/null || ! docker compose version >/dev/null 2>&1; then
  apt-get update -qq
  apt-get install -y -qq ca-certificates curl gnupg openssl python3-venv
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  echo "deb [signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release; echo $VERSION_CODENAME) stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -qq
  apt-get install -y -qq docker-ce docker-ce-cli containerd.io docker-compose-plugin
fi
ufw default deny incoming >/dev/null
ufw default allow outgoing >/dev/null
for r in 22/tcp 80/tcp 443/tcp 443/udp; do ufw allow "$r" >/dev/null; done
ufw --force enable >/dev/null
# Note: Docker-published ports bypass UFW; compose publishes only 80/443 and edge on 127.0.0.1.

echo "== 2/6 Internal secrets (kept if already present) =="
umask 077
gen() { [[ -s $SECRETS/$1 ]] || openssl rand -hex "${2:-32}" > "$SECRETS/$1"; }
gen redis-password; gen metrics-operator; gen grafana-password 24
gen JWT_SECRET_KEY; gen EVOLUTION_JWT_SECRET_KEY; gen AXIOS_OPERATOR_KEY
for k in VOICE METADATA INGESTION RETRIEVAL ASSISTANT; do gen "AXIOS_SERVICE_KEY_$k"; done
chmod 600 "$SECRETS"/*
rd() { tr -d '\n' < "$SECRETS/$1"; }

echo "== 3/6 Render gateway.env and release.env =="
{
  echo "ENVIRONMENT=staging"
  echo "DEBUG=false"
  echo "AXIOS_DEV_DOCS=0"
  echo "AXIOS_RUNTIME_DSN='$AXIOS_RUNTIME_DSN'"
  echo "AXIOS_REDIS_URL='redis://:$(rd redis-password)@redis:6379/0'"
  echo "AXIOS_DB_POOL_MAX=12"
  echo "AXIOS_CONSOLE_ORIGINS='$VERCEL_URL'"
  echo "WORKOS_REDIRECT_URI='$VERCEL_URL/auth/callback'"
  echo "WORKOS_ORGANIZATIONAL_CLIENT_ID='$WORKOS_ORGANIZATIONAL_CLIENT_ID'"
  echo "WORKOS_ORGANIZATIONAL_API_KEY='$WORKOS_ORGANIZATIONAL_API_KEY'"
  echo "WORKOS_EVOLUTION_CLIENT_ID='$WORKOS_EVOLUTION_CLIENT_ID'"
  echo "WORKOS_EVOLUTION_API_KEY='$WORKOS_EVOLUTION_API_KEY'"
  for k in JWT_SECRET_KEY EVOLUTION_JWT_SECRET_KEY AXIOS_OPERATOR_KEY \
           AXIOS_SERVICE_KEY_VOICE AXIOS_SERVICE_KEY_METADATA AXIOS_SERVICE_KEY_INGESTION \
           AXIOS_SERVICE_KEY_RETRIEVAL AXIOS_SERVICE_KEY_ASSISTANT; do
    echo "$k='$(rd "$k")'"
  done
} > "$SECRETS/gateway.env"
cat > "$SECRETS/release.env" <<ENV
AXIOS_GATEWAY_ENV_FILE=$SECRETS/gateway.env
AXIOS_REDIS_PASSWORD_FILE=$SECRETS/redis-password
AXIOS_OPERATOR_SECRET_FILE=$SECRETS/metrics-operator
AXIOS_GRAFANA_PASSWORD_FILE=$SECRETS/grafana-password
AXIOS_PUBLIC_HOST=$PUBLIC_HOST
AXIOS_ACME_EMAIL=$ACME_EMAIL
AXIOS_EDGE_PORT=8080
ENV
chmod 600 "$SECRETS/gateway.env" "$SECRETS/release.env"

echo "== 4/6 Database migrations (staging DB, migration DSN) =="
cd "$ROOT"
through=$(ls database/migrations/*.sql | sort | tail -1 | xargs basename)
docker run --rm -v "$ROOT":/src:ro -e AXIOS_MIGRATION_DSN -w /src python:3.12-slim \
  sh -c 'pip install -q --no-cache-dir "psycopg[binary]" >/dev/null 2>&1 && PYTHONPATH=/src python database/release_migrate.py --through "$0"' "$through"

echo "== 5/6 Verify runtime role is restricted =="
docker run --rm -v "$ROOT":/src:ro -e AXIOS_RUNTIME_DSN -w /src python:3.12-slim sh -c '
pip install -q --no-cache-dir "psycopg[binary]" >/dev/null 2>&1 && PYTHONPATH=/src python - <<PY
import os, psycopg
from shared.auth.foundation.store import RESTRICTED_LOGIN_SQL
with psycopg.connect(os.environ["AXIOS_RUNTIME_DSN"], connect_timeout=5) as c:
    assert c.execute(RESTRICTED_LOGIN_SQL).fetchone()[0] is True, "runtime role is NOT restricted"
    rls = c.execute("select count(*) from pg_class cl join pg_namespace n on n.oid=cl.relnamespace where cl.relrowsecurity and n.nspname in (\$\$identity\$\$,\$\$organizations\$\$,\$\$access\$\$)").fetchone()[0]
    assert rls > 0, "no RLS-enabled tables found"
    print("runtime role restricted; RLS tables:", rls)
PY'

echo "== 6/6 Start core stack (no optional profiles) =="
docker compose -p "$PROJECT" --env-file "$SECRETS/release.env" \
  -f infra/compose.release.yml -f infra/compose.linux-vm.yml \
  up -d --build --wait --wait-timeout 300

echo "== Public checks =="
base=https://$PUBLIC_HOST
code() { curl -s -o /dev/null -w '%{http_code}' --retry 5 --retry-delay 5 --retry-connrefused "$@"; }
fail=0
chk() { local want=$1 got; shift; got=$(code "$@" || true); echo "$got (want $want) $*"; [[ $got == "$want" ]] || fail=1; }
chk 404 "$base/readyz"
chk 404 "$base/metrics"
D='-H Sec-CH-UA-Mobile:?0 -A Mozilla/5.0(X11;Linux)Chrome/120'
for realm in evaluation organizational; do
  # authorize should answer cleanly (2xx/3xx, never 5xx); print for review
  c=$(code $D "$base/api/v1/auth/$realm/authorize" || true); echo "$realm authorize: $c"
  [[ $c =~ ^[23] ]] || fail=1
done
[[ $fail == 0 ]] && echo "Automated checks passed. Next: browser acceptance (docs/task13c1/provisioning-and-acceptance.md)." \
  || { echo "Some checks failed; inspect: docker compose -p $PROJECT logs gateway edge tls-proxy" >&2; exit 1; }
