#!/usr/bin/env bash
set -euo pipefail

if (( $# < 2 )); then
  echo 'Usage: bash infra/release/scan-images.sh OUTPUT_DIR name=image [...]' >&2
  exit 2
fi
output=$1
shift
mkdir -p "$output"
output=$(cd "$output" && pwd)
scanner=${AXIOS_TRIVY_IMAGE:-aquasec/trivy:0.65.0}

scan() {
  docker run --rm -v /var/run/docker.sock:/var/run/docker.sock \
    -v "$output:/evidence" -v axios-release-trivy-cache:/root/.cache/trivy \
    "$scanner" image --ignorefile /dev/null --timeout 6m "$@"
}

for item in "$@"; do
  name=${item%%=*}
  image=${item#*=}
  if [[ "$name" == "$image" || ! "$name" =~ ^[a-z0-9][a-z0-9-]*$ ]]; then
    echo 'Supply evidence names as name=image' >&2
    exit 2
  fi
  scan --scanners vuln --format json --output "/evidence/$name.trivy.json" "$image"
  scan --format cyclonedx --output "/evidence/$name.cdx.json" "$image"
done

python3 - "$output" "$@" <<'PY'
from collections import Counter
import json
from pathlib import Path
import sys

blocked = False
for item in sys.argv[2:]:
    name, _ = item.split("=", 1)
    report = json.loads((Path(sys.argv[1]) / f"{name}.trivy.json").read_text())
    if not report.get("Results"):
        raise SystemExit(f"{name}: missing scanner results")
    counts = Counter(
        row["Severity"] for target in report["Results"]
        for row in (target.get("Vulnerabilities") or [])
    )
    print(f"{name}: {counts['HIGH']} high, {counts['CRITICAL']} critical")
    blocked |= bool(counts["HIGH"] or counts["CRITICAL"])
raise SystemExit(1 if blocked else 0)
PY
