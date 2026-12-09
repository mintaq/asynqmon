#!/usr/bin/env bash
# PROTOTYPE (#29), throwaway: one command for the redesign prototype.
# Seeds Redis DB 2 on localhost (wiping asynq:* there), runs the Go API on
# :8080 against it and the Vite dev server on :3000. Ctrl-C stops all three.
set -euo pipefail
cd "$(dirname "$0")/../.."
trap 'kill 0' EXIT
go run ./tools/seed --redis-db 2 &
sleep 3
go run ./cmd/asynqmon --redis-db 2 --port 8080 &
cd ui
echo
echo "  Prototype: http://localhost:3000/?variant=A   (←/→ to switch, 0 = current UI)"
echo
yarn start --port 3000 --strictPort
