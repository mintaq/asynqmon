# Manual testing checklist

Run this checklist by hand before tagging a UI release, and after any change under `ui/`. It covers every UI route and every task and queue action. The data comes from `tools/seed`. The screenshots in `docs/screenshots/v0.8.4/` show each page of the redesigned UI (#5, step 2) on that data: compare against them, in light and dark. `docs/screenshots/baseline/` keeps upstream v0.7.2's UI for comparison with the original. Don't treat either as a spec.

## Setup

1. Start the seed and leave it running. It deletes every `asynq:*` key in the target DB, refills it, and keeps a worker and a scheduler alive. Active tasks and scheduler entries only exist while it runs.

   ```bash
   go run ./tools/seed                    # 127.0.0.1:6379, DB 0
   go run ./tools/seed --redis-db 2       # keep DB 0 for something else
   ```

2. In a second terminal, run asynqmon against the same DB. Use the build you are testing: `make api` embeds whatever is in `ui/build`, and `yarn start` from `ui/` serves the dev UI on :3000 against the API on :8080.

   ```bash
   go run ./cmd/asynqmon --redis-db 2     # http://localhost:8080
   ```

3. **Reset** after any destructive action. Press Ctrl-C in the seed terminal and run it again. That takes about three seconds and gives the same counts every time.

   Reset before comparing counts after a long session too, because the data drifts. `scheduled01` falls due after 10 minutes and moves to pending, `completed04` expires after an hour, and the `@every 30m` scheduler entry adds a task to `low` every half hour. No tab ever empties, but the numbers stop matching this page.

### What the seed creates

| Queue | Holds | Notes |
|---|---|---|
| `default` | all 7 states: 3 active, 45 pending (3 pages at 20 rows), 9 aggregating in 3 groups, 5 scheduled, 3 retry, 3 archived, 4 completed | the only queue with every state |
| `critical` | 1 active, 5 pending, 1 scheduled, 1 retry, 2 completed | |
| `low` | 12 pending, 3 scheduled, 2 archived, 4 aggregating in group `batch:inventory` | no worker |
| `webhooks` | 8 pending, 3 archived | no worker |
| `reports` | 3 pending, 2 scheduled | **paused** |

The seed worker processes `default` and `critical`. All of its slots are held by the active tasks, so nothing else gets picked up. If you cancel an active task, a pending task takes its slot and becomes active. Tasks you run go to pending and stay there.

Anchor tasks with fixed IDs, all in `default`:

| ID | Shows |
|---|---|
| `pending01` | long JSON payload (25 line items) |
| `pending02` | binary payload (not UTF-8) |
| `pending03` | deadline set |
| `active01`–`active03` | active, timeout 24h |
| `scheduled01`–`scheduled05` | from 10 minutes up to 7 days away; `scheduled05` has a deadline |
| `retry01`–`retry03` | multi-line error, retry in 2–6h, max retry 3 / 10 / 25 |
| `archived01`–`archived03` | archived by the worker with an error; `archived02` has a long payload, `archived03` a binary one |
| `completed01`–`completed04` | each has a long JSON result; `completed03` has a 10-minute timeout; `completed04` has a plain-text payload and a 1h TTL |

### Many servers on several hosts (`--fleet`)

The seed runs one server on one host, which is all most screens need. The `/servers` grid also needs many servers and more than one host. `--fleet` adds them, next to a running seed. It deletes and seeds nothing. It starts 12 more servers, one per `delivery_*` queue (concurrency 1 to 5), and holds some of their workers busy. Each queue also gets one scheduled task 30 days out, so idle queues exist too. Between them the queues show every level of the grid.

```bash
go run ./tools/seed --redis-db 2 --fleet          # a third terminal, next to the seed
```

asynq names a server's host from the machine's hostname, so a second host needs a second machine name: run another fleet in a container, against the same Redis. The cross-built binary needs no Go in the image; any image with a shell will do:

```bash
GOOS=linux GOARCH=$(go env GOARCH) CGO_ENABLED=0 go build -o /tmp/seed-linux ./tools/seed
docker run --rm --hostname delivery-server-774d66f9bd-gvhmw -v /tmp/seed-linux:/seed:ro \
  --entrypoint /seed redis:7-alpine --redis-addr host.docker.internal:6379 --redis-db 2 --fleet --force
```

`--force` is needed because `host.docker.internal` is not a loopback address. The two fleets share the `delivery_*` queues, so a held task may run on either host: the queue's total stays fixed, the split between hosts varies. Ctrl-C a fleet and run it again: its held tasks come back, never doubled. The `/servers` screenshots were taken with the seed and one fleet in a container named `delivery-server-774d66f9bd-9tms8`, and a second fleet in one named `…-gvhmw`.

## Modes

Run the whole checklist in the normal mode. Then run the shorter passes below.

- [ ] **Normal.** `go run ./cmd/asynqmon --redis-db 2`
- [ ] **Read-only.** `go run ./cmd/asynqmon --redis-db 2 --read-only`
  - [ ] No row checkboxes, no Actions column, no ⋯ menu on any task tab (the Aggregating tab with a group selected too), no Pause queue / Resume queue on a queue page
  - [ ] No Pause, Resume or Delete icons on the Dashboard queue table
  - [ ] No Run, Archive, Cancel or Delete buttons on a task page
  - [ ] Pages and task details still load; Settings shows **Read-only mode** on
  - [ ] The server rejects writes too: `curl -i -X POST localhost:8080/api/queues/default:pause` returns 405 and the queue stays running
- [ ] **With Credentials.** `go run ./cmd/asynqmon --redis-db 2 --auth-username operator --auth-password long-random-test-password`. The screen should match `docs/screenshots/auth/login.light.png` and `login.dark.png`
  - [ ] Any page opened without a session (try `/queues/default?status=retry`) shows the login screen at that URL: no sidebar, the Username box focused
  - [ ] A wrong password answers after about a second with "Invalid username or password." and no cookie; the screen stays
  - [ ] The right Credentials open the page that was asked for, at the same URL, and data starts polling again
  - [ ] The sidebar footer has **Log out** next to "polling every 8s"; it returns to the login screen, and in the network panel no request is sent while the login screen shows
  - [ ] The cookie (devtools → Application → Cookies) is `asynqmon_session`, `HttpOnly`, `SameSite=Strict`, path `/`, expires in 24 hours, not `Secure` on plain HTTP
  - [ ] `curl -i localhost:8080/api/queues` returns 401, `curl -i localhost:8080/` returns 200 (the UI stays public)
  - [ ] Restarting `cmd/asynqmon` logs the open browser out at its next poll
  - [ ] With `--read-only` added: the login works, and after it the read-only checks above still pass
  - [ ] With `--enable-metrics-exporter` added: `curl -s localhost:8080/metrics` still answers without a cookie
  - [ ] Only one of the two flags: the binary exits with "must be set together" instead of starting
  - [ ] Without the flags (the normal mode) there is no Log out button and no login screen
  - [ ] To recapture the screenshots: `ONLY='^dashboard$' tools/screenshots/capture.sh http://localhost:8080 "$TMPDIR/shots"`, then copy `dashboard.*.png` to `docs/screenshots/auth/login.*.png`
- [ ] **Without Prometheus** (the normal mode)
  - [ ] No **Metrics** item in the sidebar; Settings shows **Prometheus** not configured
  - [ ] `/q/metrics` opened directly shows "Prometheus is not configured" with the `--enable-metrics-exporter` and `--prometheus-addr` flags to start with
- [ ] **With Prometheus.** Prometheus scrapes asynqmon's exporter, and asynqmon queries Prometheus:

  ```bash
  go run ./cmd/asynqmon --redis-db 2 --enable-metrics-exporter --prometheus-addr=http://localhost:9090
  prometheus --config.file=tools/seed/prometheus.yml        # or the docker line in that file
  ```

  - [ ] `curl -s localhost:8080/metrics | grep asynq_queue_size` lists every seeded queue
  - [ ] **Metrics** appears in the sidebar, and `/q/metrics` draws 9 charts after one or two scrape intervals, one line per queue in the same colour on every chart
  - [ ] The window presets (1h, 6h, 1d, 8d, 30d) change the range: live, the URL has `?duration=` only and the range ends at "now"
  - [ ] The ‹ (Earlier) button moves the window back and adds `end=` to the URL; › (Later) moves it forward and is disabled while live; **Live** returns to now
  - [ ] Reloading with `?end=&duration=` keeps the same window
  - [ ] **Custom** opens the custom window controls. The shift buttons (Back 2h … 5m, Forward 5m … 2h) move the window by that much; a move that reaches now goes Live
  - [ ] A typed end time (`2026-12-09 10:00:00`, Enter) fixes the window there; text that isn't a time says "End time invalid". **Freeze at now** fixes the end at the current time
  - [ ] A typed duration (`90m`, Enter) sets `?duration=5400`: no preset is pressed and the Custom button reads `90m`; `1h30m` or `abc` says "Duration invalid"
  - [ ] The y-axis labels never repeat (a near-zero rate reads `0, 0.0025, 0.005 …`, not `0, 0, 0.01, 0.01`), and the last time label on the x-axis is not cut off
  - [ ] The **Queues** chips filter the charts to the queues pressed; **all** clears the filter

## Global

- [ ] The sidebar is always open (no toggle, no top bar, no Send Feedback link). Every link opens its page and is marked current there: Queues, Metrics (with Prometheus), Servers, Schedulers, Redis, Settings
- [ ] The sidebar's queue list shows each queue's size, its retry and archived counts in their state colours when not zero, and a pause mark on `reports`; a queue opens its page and is marked current
- [ ] Data refreshes by itself at the polling interval (watch Latency on a queue page); the sidebar footer says "polling every 8s"
- [ ] Light and dark both look right. Set **Theme** to Dark and to Light in Settings, and check System with the OS setting both ways
- [ ] Reloading any deep link (a queue tab, a task page) opens the same page, not the Dashboard

## Routes

### `/` Dashboard

- [ ] The totals strip: Total tasks with pending and active, Retry and Archived in their state colours, Processed today with succeeded, Failed today with the error rate
- [ ] The Queues panel lists 5 queues (`5 · 1 paused`); `reports` has a PAUSED badge and a desaturated, dashed distribution bar; a total row closes the table
- [ ] Hovering or tabbing to a distribution bar shows every state's count; each segment opens that state's tab (`/queues/<name>?status=<state>`)
- [ ] Sorting by each column header works in both directions; the sorted header shows its arrow. Clicking another column keeps the direction
- [ ] A queue name opens `/queues/<name>`
- [ ] **Pause** on `low`: a PAUSED badge appears. **Resume**: it goes
- [ ] **Delete** on `webhooks` (not empty) opens a one-button notice; nothing is deleted
- [ ] Empty `webhooks` (Pending → Delete All, Archived → Delete All), then **Delete** → the dialog focuses Cancel; Cancel keeps the queue; **Delete queue** removes it from the table (Reset)
- [ ] **Queue size by state** chart: one horizontal stacked bar per queue in the state colours; clicking a bar opens the queue
- [ ] The processed / failed chart: **Today** shows one stacked bar per queue (succeeded and failed today); 7d/30d/90d show one bar per day, today's with the seed run's counts. The choice survives a reload

### `/queues/:qname` Queue details

Use `default` unless stated.

- [ ] The header shows the breadcrumb `Queues / default`, the queue name, and Size, Latency, Memory, Processed today and Failed today with the error rate
- [ ] **Breadcrumb** `Queues` goes back to the Dashboard; the sidebar's queue list switches to another queue
- [ ] Each tab updates the URL (`?status=active` …) and shows its count; reloading keeps the tab
- [ ] **Go to task ID**: typing `retry02` on the Retry tab and pressing Enter opens that task's page (`/queues/default/tasks/retry02`); the list is not filtered
- [ ] Pagination on Pending: 45 tasks, pages of 20; next, previous, first and last work; **Rows per page** changes the page size and survives a reload
- [ ] Hovering a row shows the copy icon next to its ID, which copies the full ID; Tab reaches it too, with the focus ring
- [ ] Clicking a row, or its ID, opens its task page
- [ ] Hovering a payload, result or last error shows all of it in a tooltip
- [ ] `/queues/reports` shows the PAUSED badge and banner. **Resume queue** resumes it (badge and banner go), **Pause queue** pauses it again
- [ ] `/queues/no-such-queue` shows an error message, not a blank or broken page

#### Task actions

Each action has three forms: **single** (the row's action icon), **batch** (select rows with the checkboxes, then use the bar that appears: "2 selected  Run  Archive  Delete  Clear") and **all** (the ⋯ menu above the table, which shows how many tasks each item reaches: "Delete all 45"). Every delete asks first in a dialog that names the task, the queue or the group, with Cancel focused: Cancel deletes nothing. Check every cell. Batch and all are destructive, so reset between groups.

| Tab | Single | Batch | All (⋯ menu) | Expected result |
|---|---|---|---|---|
| Active | Cancel | Cancel | Cancel All | the task goes to Retry; a pending task becomes active |
| Pending | Delete, Archive | Delete, Archive | Delete All, Archive All | it disappears / moves to Archived |
| Aggregating | Run, Archive, Delete | Run, Archive, Delete | Run All, Archive All, Delete All | first pick a group in the toolbar's group select (`digest:shop-a.myshopify.com` has 5 tasks). Run moves it to Pending; group counts update |
| Scheduled | Run, Archive, Delete | Run, Archive, Delete | Run All, Archive All, Delete All | Run moves it to Pending |
| Retry | Run, Archive, Delete | Run, Archive, Delete | Run All, Archive All, Delete All | Run moves it to Pending |
| Archived | Run, Delete | Run, Delete | Run All, Delete All | Run moves it to Pending |
| Completed | Delete | Delete | Delete All | it disappears |

- [ ] Active: Cancel, batch Cancel, Cancel All
- [ ] Pending: Delete, Archive, batch Delete, batch Archive, Delete All, Archive All
- [ ] Aggregating: the group select lists 3 groups with sizes. Run, Archive, Delete, the batch forms, Run All, Archive All, Delete All. The group disappears once it is empty
- [ ] Scheduled: Run, Archive, Delete, the batch forms, Run All, Archive All, Delete All
- [ ] Retry: Run, Archive, Delete, the batch forms, Run All, Archive All, Delete All
- [ ] Archived: Run, Delete, the batch forms, Run All, Delete All
- [ ] Completed: Delete, batch Delete, Delete All
- [ ] The header checkbox selects all rows on the page, and the bar shows how many are selected; selected rows are tinted with an accent edge, unlike a hovered row
- [ ] A batch Delete's dialog body agrees with its count ("The 2 selected tasks are …", "The selected task is …")
- [ ] Each action shows a success snackbar, and an error snackbar when it fails (stop Redis briefly to force one)

### `/queues/:qname/tasks/:taskId` Task details

- [ ] The header shows the back link (`default · <State>`), the task ID with a copy button, the state chip, the type, and the actions the state allows: Run, Archive, Cancel, Delete
- [ ] Facts on the left in Identity, Timing and Retries; Payload (and Result for a completed task) on the right, each with its size, its format (json or text) and a copy button
- [ ] `pending01`: the payload is the server's first 200 characters, ending with "…" (the API cuts long payloads; v0.7.2 did the same), shown as text
- [ ] `pending02`: the binary payload says "Binary data: not printable as text."
- [ ] `active01`: State Active, Timeout 24h0s, only **Cancel**. Cancel doesn't ask: it sends the signal at once ("Cancelation signal sent to task active01") and the task moves to Retry with "context canceled" as its last error
- [ ] `scheduled05`: Next process at and Deadline
- [ ] `retry01`: the **Last error** block across the top with the full multi-line error and when it failed (local date and time, then how long ago), Retried 1 / 3 with its bar, Last failed at
- [ ] `archived02`: Last error and the payload
- [ ] `completed03`: Completed at, Result, TTL, Timeout 10m0s
- [ ] **Run** and **Archive** change the state chip and show a snackbar; **Delete** asks first (Cancel focused), then returns to the queue tab the task was in, with "Pending task deleted"
- [ ] An aggregating task, opened from the Aggregating tab, shows no actions and no Group fact (the task API doesn't say which group it is in); act on it from the Aggregating tab
- [ ] The back link returns to the queue on the tab of the task's current state; the Queue fact opens the queue
- [ ] `/queues/default/tasks/no-such-id` shows "Task not found" with **Back to default** and **All queues**

### `/servers`

With the seed alone:

- [ ] The subtitle says "1 host · 1 server · 2 queues · 4 of 4 workers busy"; **Grid** is pressed and the URL has no `?view=`
- [ ] **Grid**: rows `critical` and `default`, one host column (the full host name, no `hosts:` line) and **All hosts**, then the **All queues** row. Both queue cells read `1/4*` and `3/4*` in the full colour: the one server is out of workers, so both queues wait though neither uses all 4. **All queues** reads `4/4` (the shared server counted once), not `4/8`
- [ ] The legend names idle, busy, near full, full, no server (`—`), server not running and `*` shared capacity
- [ ] Hovering a cell shows the queue, the host, busy/capacity and the server (PID, running, 4/4 busy, started); Tab reaches every cell with servers and every total but the corner one, and the accent focus ring shows outside the cell, also on the full colour
- [ ] A queue name opens its queue page
- [ ] Clicking the `default` cell presses it (a ring in the text colour), adds `?host=…&queue=default` and shows **Servers on … serving `default`** below the grid with the table's row of that server; clicking it again, or **Close**, removes both. The **All hosts** cell of a queue gives `?queue=` and **Servers serving …**; a host's **All queues** cell gives `?host=` and **Servers on …**
- [ ] With a cell selected, reload and back/forward keep it; editing the URL to `?host=no-such-host&queue=default` shows "No server on `no-such-host` serves `default` right now." and **Close**
- [ ] **Table** adds `?view=table` (keeping any selection in the URL, unused there) and shows the table: one row with Host:PID, Started, Status running, Queues (priority) `default:3 critical:1` and Workers busy 4/4
- [ ] The row's chevron hides and shows its active workers (open by default): the 4 active tasks with task ID (opens the task), type, queue (opens the queue's Active tab), payload and start time, next to the queue priorities
- [ ] **Grid** goes back to the grid and drops `?view=`

With the seed and two fleets on two hosts (see [Setup](#many-servers-on-several-hosts---fleet)), the `servers*.png` screenshots:

- [ ] The subtitle says "2 hosts · 25 servers · 14 queues · 48 of 82 workers busy"; above the grid, `hosts: delivery-server-774d66f9bd-…`, and the host columns read `9tms8` and `gvhmw` (the full name on hover)
- [ ] 14 rows: `critical`, `default`, then the 12 `delivery_*` queues; `critical` and `default` show `—` on a dashed border under `gvhmw` (no server there serves them)
- [ ] Each `delivery_*` row's **All hosts** cell reads twice the fleet's plan: `delivery_email` `10/10` full, `delivery_crm` `6/8` near full, `delivery_webhooks` `2/8` busy, `delivery_analytics` `0/4` idle; **All queues** reads `48/82` in total, and each host's column adds up to its servers' capacity (`…/43` with the seed's server, `…/39`)
- [ ] Cells read clearly in light and dark mode
- [ ] Sorting the table by each column header (Host:PID, Started, Status, Queues, Workers busy) works in both directions; the sorted header shows its arrow

A server that is not running (status `stopped` or `closed`, e.g. one that got SIGTSTP) gives its cells and totals a red border; the UI tests cover it, the seed has no way to show it.

### `/schedulers`

- [ ] 3 entries: `@every 30m` → `low`, `0 3 * * *` → `reports`, `0 9 * * 1` → `default`, each with Entry ID, Spec with its description in words ("every day at 03:00", marked cron time), Type, Payload, Options, Next and Previous
- [ ] The subtitle names the next entry to fire
- [ ] The row's chevron opens the entry's definition and enqueue history in the row and adds `?entry=<id>` to the URL; a reload keeps it open, and the chevron closes it. The history says "Not enqueued yet" until the entry fires: `@every 30m` fires 30 minutes after the seed starts. Its task IDs are plain text, not links
- [ ] Sorting by each column header works in both directions; entries start sorted by Next, and the sorted header shows its arrow

### `/redis`

- [ ] The header shows the address, version and uptime; the Server, Memory, Connections and Persistence panels load
- [ ] The INFO table lists every key (`306/306` or so); the filter box narrows it to keys and values containing the text, and the section buttons (All, Server, Clients, Memory, … Keyspace) to one section
- [ ] Against a Redis cluster, the page shows the queue locations and CLUSTER NODES panels (needs `--redis-cluster-nodes`; skip without a cluster)

### `/settings`

- [ ] **Polling interval** slider (2–20 s): changing it shows "Polling interval saved", changes the refresh rate and the sidebar footer, and survives a reload
- [ ] **Theme**: System, Light and Dark each apply at once and survive a reload
- [ ] **Rows per page** (10, 20, 30, 60, 100) sets the page size of the task tables and survives a reload
- [ ] The **Server** panel shows Read-only mode, Prometheus (the address or "not configured") and Root path
- [ ] Settings live in `localStorage` key `asynqmon:state`. Settings saved by an older build (v0.7.2's format: `{"settings":{"pollInterval":5,"themePreference":1,...}}`) still load after an upgrade

### `/no-such-page`

- [ ] "Page not found" names the path, **Go to Queues** opens the Dashboard, and each queue under "Or jump to a queue" opens that queue

### `/q/metrics`

See **With Prometheus** and **Without Prometheus** under Modes.

## Embedded under a root path

Revotekk apps mount asynqmon as a library at `/monitoring`, which `cmd/asynqmon` cannot reproduce. Check it in a consuming app (`spf-edd` locally or on staging):

- [ ] `/monitoring/` loads, every asset request returns 200, and links and reloads keep the `/monitoring` prefix
