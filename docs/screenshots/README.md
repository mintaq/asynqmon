# UI screenshots

Two sets, both taken on data from `tools/seed`. Files are named `<route>.<light|dark>.png` and are 1440×1400 viewport shots, not full pages.

- `v0.8.4/` is the redesigned UI of step 2 of #5 (#43–#49, with the review fixes), the current reference: compare UI changes against it.
- `baseline/` is fork commit `f546cb6`, which is still upstream v0.7.2's UI, from before the rewrite tracked in #5. Keep it unchanged, for comparison with the original.
- `auth/` is the login screen (#35), from a server started with `--auth-username` and `--auth-password`: `/` captured without a session. How to recapture is in `docs/manual-testing.md` (With Credentials).

In each set:

- `*.png`: every route of `capture.sh` in the normal mode. The `metrics-no-prometheus` shot is `/q/metrics` with no Prometheus configured.
- `read-only/`: the pages whose action controls disappear under `--read-only` (in `v0.8.4/`, also a task page, which now has action buttons).
- `v0.8.4/metrics-prometheus.*.png` only: `/q/metrics` with Prometheus scraping the seeded server for a few minutes, taken by hand (see below).

Gaps. These need a click that a one-shot headless capture can't provide, so check them by hand with `docs/manual-testing.md`:

- the Aggregating tab with a group selected (the selected group is component state, not in the URL)
- expanded rows on Schedulers, other sort orders, the Dashboard's Today chart, the Metrics custom window popover, dialogs, menus and snackbars

## Capturing

Start the seed and an asynqmon built from the code you want to capture, then:

```bash
go run ./tools/seed --redis-db 2 &
go run ./cmd/asynqmon --redis-db 2 --port 8099 &
tools/screenshots/capture.sh http://localhost:8099 docs/screenshots/<name>
ONLY='^queue-default-' tools/screenshots/capture.sh http://localhost:8099 /tmp/shots   # a subset
```

The read-only set comes from a second server started with `--read-only`:

```bash
go run ./cmd/asynqmon --redis-db 2 --port 8098 --read-only &
ONLY='^(dashboard|queue-default-(active|pending|retry)|task-retry-01)$' \
  tools/screenshots/capture.sh http://localhost:8098 docs/screenshots/<name>/read-only
```

`capture.sh` has no route for the Metrics charts, because they need a server started with `--enable-metrics-exporter --prometheus-addr=…` and a Prometheus scraping it (see "With Prometheus" in `docs/manual-testing.md`). After a few minutes of scrapes, run the script's Chrome command by hand on `/q/metrics` (the default 1h window), once plain and once with `--force-dark-mode`, into `metrics-prometheus.<light|dark>.png`.

The script uses headless Chrome with a fresh profile for every shot, so saved settings never leak in. The light shots follow Chrome's default, and the dark shots use `--force-dark-mode`, which the UI's "System default" theme follows. Timestamps, latency and "N ago" values differ between runs, so compare layout and styling, not those numbers.
