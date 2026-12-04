#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 3 || ! $1 =~ ^axios-(staging|production)$ ]]; then
  echo "Usage: bash infra/release/rollout.sh axios-staging candidate.env previous.env" >&2
  exit 2
fi

project=$1
candidate=$2
previous=$3
base=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)

exec 9>"/tmp/$project.rollout.lock"
flock -n 9 || { echo "Another rollout is active" >&2; exit 1; }

compose() {
  local env_file=$1
  shift
  env -u AXIOS_GATEWAY_IMAGE -u AXIOS_CONSOLE_IMAGE docker compose -p "$project" \
    --env-file "$env_file" -f "$base/compose.release.yml" "$@"
}

validate() {
  test -f "$1"
  local images
  images=$(compose "$1" config --images gateway console)
  test "$(grep -Ec '^[^[:space:]]+@sha256:[a-f0-9]{64}$' <<< "$images")" = 2
}

validate "$candidate"
validate "$previous"
compose "$candidate" pull gateway console edge
if compose "$candidate" up -d --no-build --scale gateway=2 --wait --wait-timeout 120; then
  echo "New release is healthy"
else
  echo "Health gate failed. Restoring previous runtime images." >&2
  compose "$previous" up -d --no-build --scale gateway=2 --wait --wait-timeout 120
  exit 1
fi
