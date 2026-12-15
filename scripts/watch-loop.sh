#!/usr/bin/env bash
# Run one bounty scan every INTERVAL seconds, forever, with a lock so a slow scan
# never overlaps the next one. Start it in a terminal or from a systemd unit:
#   INTERVAL=600 scripts/watch-loop.sh
set -u
cd "$(dirname "$0")/.." || exit 1
INTERVAL="${INTERVAL:-600}"
LOCK="data/.watch.lock"

while true; do
  if ! mkdir "$LOCK" 2>/dev/null; then
    echo "previous scan still running, skipping this turn"
  else
    trap 'rmdir "$LOCK" 2>/dev/null' EXIT
    date -u +"%Y-%m-%dT%H:%M:%SZ starting scan"
    npm run -s watch 2>&1 | tail -20
    rmdir "$LOCK" 2>/dev/null
    trap - EXIT
  fi
  sleep "$INTERVAL"
done
