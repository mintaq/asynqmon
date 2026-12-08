# UI screenshots

`baseline/` shows the UI of fork commit `f546cb6`, which is still upstream v0.7.2's UI, from before the rewrite tracked in #5. The data comes from `tools/seed`. Each later UI ticket compares its result against these. Files are named `<route>.<light|dark>.png` and are 1440×1400 viewport shots, not full pages.

- `baseline/*.png`: every route in the normal mode. The `metrics-no-prometheus` shot is `/q/metrics` with no Prometheus configured.
- `baseline/read-only/`: the pages whose action controls disappear under `--read-only`.

Gaps. These need a click or a Prometheus server that a one-shot headless capture can't provide, so check them by hand with `docs/manual-testing.md`:

- the Aggregating tab with a group selected (the selected group is component state, not in the URL)
- the Metrics charts with Prometheus
- expanded rows on Servers and Schedulers, dialogs and snackbars

## Capturing

Start the seed and an asynqmon built from the code you want to capture, then:

```bash
go run ./tools/seed --redis-db 2 &
go run ./cmd/asynqmon --redis-db 2 --port 8099 &
tools/screenshots/capture.sh http://localhost:8099 docs/screenshots/<name>
ONLY='^queue-default-' tools/screenshots/capture.sh http://localhost:8099 /tmp/shots   # a subset
```

The script uses headless Chrome with a fresh profile for every shot, so saved settings never leak in. The light shots follow Chrome's default, and the dark shots use `--force-dark-mode`, which the UI's "System default" theme follows. Timestamps, latency and "N ago" values differ between runs, so compare layout and styling, not those numbers.
