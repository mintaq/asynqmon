# Manual testing checklist

Run this checklist by hand before tagging a UI release, and after any change under `ui/`. It covers every UI route and every task and queue action. The data comes from `tools/seed`. The screenshots in `docs/screenshots/baseline/` show what each page looked like before the UI rewrite (#5): compare against them. Don't treat them as a spec.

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

## Modes

Run the whole checklist in the normal mode. Then run the shorter passes below.

- [ ] **Normal.** `go run ./cmd/asynqmon --redis-db 2`
- [ ] **Read-only.** `go run ./cmd/asynqmon --redis-db 2 --read-only`
  - [ ] No row checkboxes, no Actions column, no ⋯ bulk menu on any task tab, no Pause/Resume on a queue page
  - [ ] No Pause, Resume or Delete on the Dashboard queue table
  - [ ] Pages and task details still load
  - [ ] The server rejects writes too: `curl -i -X POST localhost:8080/api/queues/default:pause` returns 405 and the queue stays running
- [ ] **Without Prometheus** (the normal mode)
  - [ ] No **Metrics** item in the sidebar
  - [ ] `/q/metrics` opened directly shows the time controls and no charts, and no error crashes the page
- [ ] **With Prometheus.** Prometheus scrapes asynqmon's exporter, and asynqmon queries Prometheus:

  ```bash
  go run ./cmd/asynqmon --redis-db 2 --enable-metrics-exporter --prometheus-addr=http://localhost:9090
  prometheus --config.file=tools/seed/prometheus.yml        # or the docker line in that file
  ```

  - [ ] `curl -s localhost:8080/metrics | grep asynq_queue_size` lists every seeded queue
  - [ ] **Metrics** appears in the sidebar, and `/q/metrics` draws the charts after one or two scrape intervals
  - [ ] **Realtime: 1h**, the ◀ 1h / 1h ▶ buttons and the filter menu each change the charts and the `endtime` / `duration` query parameters
  - [ ] Reloading with those query parameters keeps the same window

## Global

- [ ] The sidebar ☰ toggle collapses and expands the drawer, and the state survives a reload
- [ ] Every sidebar link opens its page: Queues, Servers, Schedulers, Redis, Metrics (with Prometheus), Settings
- [ ] **Send Feedback** opens upstream's issue tracker (`hibiken/asynqmon`) in a new tab
- [ ] Data refreshes by itself at the polling interval (watch Latency on a queue page)
- [ ] Light and dark both look right. Set **Dark Theme** to Always and to Never in Settings, and check System default with the OS setting both ways
- [ ] Reloading any deep link (a queue tab, a task page) opens the same page, not the Dashboard
- [ ] `/no-such-page` shows the not-found page

## Routes

### `/` Dashboard

- [ ] The totals strip: Total tasks with pending and active, Retry and Archived in their state colours, Processed today with succeeded, Failed today with the error rate
- [ ] The Queues panel lists 5 queues (`5 · 1 paused`); `reports` has a PAUSED badge and a desaturated, dashed distribution bar; a total row closes the table
- [ ] Hovering or tabbing to a distribution bar shows every state's count; each segment opens that state's tab (`/queues/<name>?status=<state>`)
- [ ] Sorting by each column header works in both directions; the sorted header shows its arrow
- [ ] A queue name opens `/queues/<name>`
- [ ] **Pause** on `low`: a PAUSED badge appears. **Resume**: it goes
- [ ] **Delete** on `webhooks` (not empty) opens a one-button notice; nothing is deleted
- [ ] Empty `webhooks` (Pending → Delete All, Archived → Delete All), then **Delete** → the dialog focuses Cancel; Cancel keeps the queue; **Delete queue** removes it from the table (Reset)
- [ ] **Queue size by state** chart: one horizontal stacked bar per queue in the state colours; clicking a bar opens the queue
- [ ] **Processed / failed per day** chart: today's bar shows the seed run's counts; 7d/30d/90d switch the range, and the choice survives a reload

### `/queues/:qname` Queue details

Use `default` unless stated.

- [ ] The header shows the breadcrumb `Queues / default`, the queue name, and Size, Latency, Memory, Processed today and Failed today with the error rate
- [ ] **Breadcrumb** `Queues` goes back to the Dashboard; the sidebar's queue list switches to another queue
- [ ] Each tab updates the URL (`?status=active` …) and shows its count; reloading keeps the tab
- [ ] **Go to task ID**: typing `retry02` on the Retry tab and pressing Enter opens that task's page (`/queues/default/tasks/retry02`); the list is not filtered
- [ ] Pagination on Pending: 45 tasks, pages of 20; next, previous, first and last work; **Rows per page** changes the page size and survives a reload
- [ ] Hovering a row shows the copy icon next to its ID, which copies the full ID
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
- [ ] Each action shows a success snackbar, and an error snackbar when it fails (stop Redis briefly to force one)

### `/queues/:qname/tasks/:taskId` Task details

- [ ] `pending01`: the long payload is pretty-printed and scrolls
- [ ] `pending02`: the binary payload shows as non-printable bytes
- [ ] `active01`: State active, Started time
- [ ] `scheduled05`: Next Process Time and Deadline
- [ ] `retry01`: Retry 1/3, Last Failure with the full multi-line error
- [ ] `archived02`: Last Failure and the long payload
- [ ] `completed03`: Completed time, Result, TTL, Timeout 600 seconds
- [ ] An aggregating task, opened from the Aggregating tab, shows its group
- [ ] The breadcrumb and **Go back** return to the queue tab you came from
- [ ] `/queues/default/tasks/no-such-id` shows an error message, not a blank or broken page

### `/servers`

- [ ] One server is listed with Host:PID, Queues (`default`, `critical` with priorities), Started, Status active and 4 Active Workers
- [ ] Expanding the row lists the 4 active tasks with queue, task ID and payload

### `/schedulers`

- [ ] 3 entries: `@every 30m` → `low`, `0 3 * * *` → `reports`, `0 9 * * 1` → `default`, each with Spec, Type, Payload, Options, Next Enqueue and Prev Enqueue
- [ ] **See History** opens the enqueue history. It is empty until an entry has fired: `@every 30m` fires 30 minutes after the seed starts

### `/redis`

- [ ] Version, uptime, connections, memory and the full INFO table load
- [ ] Against a Redis cluster, the page shows the cluster section (needs `--redis-cluster-nodes`; skip without a cluster)

### `/settings`

- [ ] **Polling Interval** slider: changing it changes the refresh rate, and the value survives a reload
- [ ] **Dark Theme**: System default, Always and Never each apply at once and survive a reload
- [ ] Settings live in `localStorage` key `asynqmon:state`. Settings saved by an older build still load after an upgrade

### `/q/metrics`

See **With Prometheus** and **Without Prometheus** under Modes.

## Embedded under a root path

Revotekk apps mount asynqmon as a library at `/monitoring`, which `cmd/asynqmon` cannot reproduce. Check it in a consuming app (`spf-edd` locally or on staging):

- [ ] `/monitoring/` loads, every asset request returns 200, and links and reloads keep the `/monitoring` prefix
