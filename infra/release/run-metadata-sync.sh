#!/bin/sh
set -eu

interval=${AXIOS_METADATA_SYNC_INTERVAL:-900}
case $interval in
  ''|*[!0-9]*) exit 64 ;;
esac
if [ "$interval" -lt 60 ] || [ "$interval" -gt 86400 ]; then
  echo "Sync interval must be between 60 and 86400 seconds." >&2
  exit 64
fi

set -- /workflows/*.ingest.yaml
if [ ! -f "$1" ]; then
  echo "No approved *.ingest.yaml workflows found." >&2
  exit 64
fi

while true; do
  for workflow do
    name=${workflow##*/}
    if timeout -k 15s 10m metadata ingest -c "$workflow"; then
      printf '%s %s\n' "Completed" "$name"
    else
      printf '%s %s\n' "Ingestion failed. The next schedule will retry" "$name" >&2
    fi
  done
  sleep "$interval"
done
