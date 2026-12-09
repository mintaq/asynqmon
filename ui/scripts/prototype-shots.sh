#!/usr/bin/env bash
# PROTOTYPE (#29), throwaway: screenshot one variant's three screens in light
# and dark, against `yarn prototype` (Vite on :3000).
#   [ONLY=regex] [BASE=url] scripts/prototype-shots.sh <A|B|C|0> <out-dir>
set -euo pipefail
V=$1 OUT=$2
BASE=${BASE:-http://localhost:3000}
CHROME=${CHROME:-"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"}
mkdir -p "$OUT"
ROUTES=(
  "dashboard|/"
  "queue-retry|/queues/default?status=retry"
  "queue-pending|/queues/default?status=pending"
  "queue-aggregating|/queues/default?status=aggregating"
  "task-retry01|/queues/default/tasks/retry01"
  "task-completed03|/queues/default/tasks/completed03"
  "servers|/servers"
  "schedulers|/schedulers"
  "redis|/redis"
  "metrics|/q/metrics"
  "metrics-off|/q/metrics?prometheus=off"
  "settings|/settings"
  "not-found|/no-such-page"
)
ONLY=${ONLY:-.}
for entry in "${ROUTES[@]}"; do
  name=${entry%%|*} path=${entry#*|}
  [[ $name =~ $ONLY ]] || continue
  sep='?'; [[ $path == *\?* ]] && sep='&'
  for mode in light dark; do
    file="$OUT/$name.$mode.png"; rm -f "$file"
    profile=$(mktemp -d "${TMPDIR:-/tmp}/protoshot.XXXXXX")
    "$CHROME" --headless=new --disable-gpu --hide-scrollbars --no-first-run \
      --user-data-dir="$profile" --window-size=1440,1000 \
      --virtual-time-budget=5000 --screenshot="$file" \
      "$BASE$path${sep}variant=$V&mode=$mode" >/dev/null 2>&1 || true
    rm -rf "$profile"
    [[ -s $file ]] || { echo "no screenshot for $path ($mode)" >&2; exit 1; }
  done
  echo "$name"
done
