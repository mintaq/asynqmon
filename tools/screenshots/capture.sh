#!/usr/bin/env bash
# Screenshot every asynqmon UI route in light and dark mode with headless
# Chrome. Run it against a server that shows the data from tools/seed.
#
#   tools/screenshots/capture.sh [BASE_URL] [OUT_DIR]
#
#   BASE_URL  default http://localhost:8080
#   OUT_DIR   default docs/screenshots/baseline
#   ONLY      optional env var: extended regex; only matching route names
#   CHROME    optional env var: path to the Chrome binary
#
# Each shot starts from a fresh Chrome profile, so the UI's saved settings are
# empty and its theme follows the system. The light shot forces a light
# preferred colour scheme (headless Chrome otherwise follows the OS, which may
# be dark), and --force-dark-mode gives dark. Files are named <route>.<light|dark>.png.
set -euo pipefail

BASE=${1:-http://localhost:8080}
OUT=${2:-docs/screenshots/baseline}
CHROME=${CHROME:-"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"}
ONLY=${ONLY:-.}

# name|path. Task IDs are the fixed anchor IDs from tools/seed.
ROUTES=(
  "dashboard|/"
  "servers|/servers"
  "servers-selected|/servers?queue=default"
  "servers-table|/servers?view=table"
  "schedulers|/schedulers"
  "redis|/redis"
  "settings|/settings"
  "metrics-no-prometheus|/q/metrics"
  "not-found|/no-such-page"
  "queue-default-active|/queues/default?status=active"
  "queue-default-pending|/queues/default?status=pending"
  "queue-default-aggregating|/queues/default?status=aggregating"
  "queue-default-scheduled|/queues/default?status=scheduled"
  "queue-default-retry|/queues/default?status=retry"
  "queue-default-archived|/queues/default?status=archived"
  "queue-default-completed|/queues/default?status=completed"
  "queue-reports-paused|/queues/reports?status=pending"
  "task-pending-01|/queues/default/tasks/pending01"
  "task-pending-02-binary|/queues/default/tasks/pending02"
  "task-active-01|/queues/default/tasks/active01"
  "task-scheduled-05|/queues/default/tasks/scheduled05"
  "task-retry-01|/queues/default/tasks/retry01"
  "task-archived-02|/queues/default/tasks/archived02"
  "task-completed-03|/queues/default/tasks/completed03"
)

mkdir -p "$OUT"
profile_root=$(mktemp -d)
trap 'rm -rf "$profile_root"' EXIT

shot() { # shot <file> <url> [extra chrome flags...]
  local file=$1 url=$2
  shift 2
  local profile
  profile=$(mktemp -d "$profile_root/p.XXXXXX")
  rm -f "$file"
  # Chrome on macOS can exit non-zero after writing the screenshot (display
  # link errors in headless mode), so judge by the file, not the exit code.
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --no-first-run \
    --user-data-dir="$profile" --window-size=1440,1400 \
    --virtual-time-budget=6000 --screenshot="$file" "$@" "$url" \
    >/dev/null 2>&1 || true
  if [[ ! -s $file ]]; then
    echo "no screenshot written for $url" >&2
    exit 1
  fi
}

n=0
for entry in "${ROUTES[@]}"; do
  name=${entry%%|*}
  path=${entry#*|}
  [[ $name =~ $ONLY ]] || continue
  shot "$OUT/$name.light.png" "$BASE$path" --blink-settings=preferredColorScheme=1
  shot "$OUT/$name.dark.png" "$BASE$path" --force-dark-mode
  echo "$name"
  n=$((n + 1))
done
echo "captured $n routes x 2 themes into $OUT"
