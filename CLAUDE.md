# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this repo is

A fork of upstream [`hibiken/asynqmon`](https://github.com/hibiken/asynqmon), the web UI for the asynq Redis task queue, forked at upstream v0.7.2 (`d1b8894`). `origin` is `mintaq/asynqmon`. The Go code and the REST API still behave exactly like v0.7.2. The UI looks and routes the same as v0.7.2, but since `v0.8.1` it runs on a different stack (#5, step 1a): Vite instead of Create React App (#13), MUI 9 instead of Material-UI v4 (#14–#17), React 19 (#17) and React Router 8 (#18), plus axios 1.x and bundled Roboto (#12). Step 1b is replacing Redux with TanStack Query one screen at a time; Servers (#20) and Schedulers, Redis and Metrics (#22) are done, the other screens are still on Redux. Upstream history uses `(ui):` for UI-only commits.

- **The module path is `github.com/mintaq/asynqmon`** (`go.mod`, every internal import, the README examples). Upstream code or snippets pasted in still say `hibiken/asynqmon` and need renaming.
- **Releases are Go module tags only**, starting at `v0.8.0`. The README says this fork publishes no binaries or Docker images. Once `proxy.golang.org` has cached a tag, its content is fixed: never delete and re-push a tag, release a new patch version instead. `gh release create --target` needs the full 40-character SHA or a branch name.
- **Only `spf-edd` uses the fork** (`v0.8.1`, since mintaq/spf-edd#10). Every other Revotekk app (`shopify-app-base`, `spf-shipping-protection`, etc.) still requires upstream `github.com/hibiken/asynqmon v0.7.2`. The apps embed asynqmon as a library (`asynqmon.New(...)` mounted at `/monitoring` with `http.Handle(h.RootPath()+"/", h)`), not as the standalone binary. To switch an app:
  - Change its import (`internal/core/queue_server.go`, or `internal/queue/monitoring_server.go` in the older repos) and run `go get github.com/mintaq/asynqmon@<tag>` from its `backend/`. The fork is a public module, so no `GOPRIVATE` or token is needed.
  - The fork requires older `asynq` and `go-redis` than the apps use (v0.24.1 and v9.0.4, the same as upstream v0.7.2). Minimal version selection keeps the app's newer versions, so nothing gets downgraded.
  - Use `v0.8.2` or later. Earlier tags declare `go 1.16`, which makes `go mod tidy` fail in the app with an ambiguous `googleapis/rpc/status` import (mintaq/spf-edd#11).
  - Check `/monitoring` on staging before merging: in `spf-edd`, a push to `main` deploys to production.
- **CI is one workflow, `.github/workflows/ci.yml`**, run on every PR and on push to `master`. The `go` job builds and tests with the latest stable Go. `go.mod` says `go 1.21` on purpose: it is the minimum for library consumers (every Revotekk app is on 1.24+), and anything at 1.17 or above turns on module graph pruning. Under `go 1.16`, consumers loaded the whole transitive graph, including `asynq/x`'s 2021 dependencies, which pull in a 2020 `genproto` that makes `go mod tidy` fail with an ambiguous `googleapis/rpc/status` import (mintaq/spf-edd#11). Don't lower it. The Dockerfile's Go stage (`golang:1.27-alpine`) must stay at or above it. The `ui` job runs `yarn install --frozen-lockfile` and `yarn build`, then fails if `ui/build` differs from the committed copy. The Node version for CI and local work is in `.nvmrc` at the repo root, which CI reads with `node-version-file`. The Dockerfile's frontend stage uses the `node:24-alpine` image instead: keep its major in step with `.nvmrc`.

## Commands

```bash
go build -o /dev/null ./...          # compile check
go test ./...                        # all Go tests (cmd/asynqmon; tools/seed needs local Redis, else skips)
go test ./cmd/asynqmon -run TestParseFlags -v

make api                             # build ./api binary, skipping the UI build (embeds whatever is in ui/build)
make assets                          # yarn install (if needed) + yarn build into ui/build
make build                           # assets, then ./asynqmon binary
make docker                          # build image and run it against host.docker.internal:6379
./asynqmon --redis-addr=localhost:6379 --port=8080   # flags also read from env: REDIS_URL, PORT, READ_ONLY, ...
```

UI, from `ui/` (Vite 8, React 19, React Router 8, TanStack Query 5, Redux Toolkit 2, MUI 9, TypeScript 5.9):

```bash
yarn install
yarn start        # Vite dev server on :3000; proxies /api to the Go server (run it alongside)
ASYNQMON_API_URL=http://localhost:8113 yarn start --port 3113   # other ports
yarn build        # tsc type check (test files included), then vite build into ui/build
yarn vitest run                          # all UI unit tests (Vitest, jsdom)
yarn vitest run src/path/to/file.test.ts # one test file
```

`ui/node_modules` is not installed by default. Use the Node version in `.nvmrc` (React Router 8 needs Node 22.22+, and yarn refuses to install on older Node). The dev proxy target is `ASYNQMON_API_URL`, default `http://localhost:8080`, and expects the Go server at an empty root path. The Vite config is `ui/vite.config.mts` (`.mts` so it loads as ESM). Rebuilding unchanged sources gives a byte-identical `ui/build`, on macOS and Linux alike.

## Manual testing

UI unit tests (`ui/src/**/*.test.{ts,tsx}`, Vitest in jsdom with Testing Library, set up in `vite.config.mts` and `src/setupTests.ts`) cover hooks, providers and views with `api.ts` mocked; they never reach the Go server, and nothing in them is bundled. A UI change is still checked by hand against seeded data, using `docs/manual-testing.md` (every route and action, read-only mode, with and without Prometheus). The result is compared with the v0.7.2 screenshots in `docs/screenshots/baseline/`.

```bash
go run ./tools/seed --redis-db 2     # deletes asynq:* in DB 2, seeds, keeps running; Ctrl-C, then rerun to reset
go run ./cmd/asynqmon --redis-db 2   # second terminal, http://localhost:8080
tools/screenshots/capture.sh http://localhost:8080 docs/screenshots/<name>   # headless Chrome, light + dark
```

- The seed refuses a non-loopback `--redis-addr` unless given `--force`, because the wipe would hit any app sharing that Redis.
- Active tasks and scheduler entries exist only while the seed runs. Its worker's concurrency equals the number of active tasks, so pending tasks stay pending. The worker acts on the task ID prefix (`retry…`, `archived…`, `completed…`), and any other ID blocks until shutdown.
- Anchor tasks have fixed IDs (`pending01`, `retry01`, `completed03` …; the full table is in the checklist), so task-detail URLs are stable. Don't use `-` in seeded IDs: the UI shows only the part before the first `-`.
- Seeded payloads must be compact JSON. asynqmon's default formatter shows anything containing `\n` as "non-printable bytes".
- `go test ./tools/seed` seeds DB 15 on `127.0.0.1:6379` and asserts through `asynq.Inspector`. It skips without Redis.

## Architecture

**Go library (package `asynqmon`, repo root).** `handler.go` is the public API: `New(Options) *HTTPHandler` builds a gorilla/mux subrouter under `Options.RootPath`. Each `*_handlers.go` file holds the handler funcs for one resource (queues, tasks, groups, servers, scheduler entries, redis info, metrics). All of them are thin wrappers over `*asynq.Inspector`. `conversion_helpers.go` converts asynq types into JSON-tagged internal types and holds the `PayloadFormatter` / `ResultFormatter` hooks.

- REST routes use Google-style custom verbs in the path (`/queues/{qname}:pause`, `/retry_tasks:batch_run`). Every task state (pending, active, scheduled, retry, archived, completed, aggregating) gets its own near-identical set of list, delete, run and archive routes, plus `:*_all` and `:batch_*` variants. Adding an action means touching every state.
- `ReadOnly` is enforced server-side by middleware that rejects every non-GET request under `/api`. The UI only hides the buttons.
- `/api/redis_info` is registered only for `*redis.Client` or `*redis.ClusterClient`, so other `RedisConnOpt` types get no route. The request then falls through to the SPA fallback, which answers 200 with `index.html`, not 404; `RedisInfoView` then shows only its title, as v0.7.2 did.

**UI embedding and runtime config.** `//go:embed ui/build/*` bakes the built bundle into the Go package, so `ui/build/` is **committed** and must be rebuilt and committed together with any UI source change. Otherwise the binary and library consumers serve the old UI. CI fails a PR that forgets. Everything outside `/api` falls through to `uiAssetsHandler` (`static.go`). It serves files from the embed FS and renders `index.html` for any unknown path (SPA fallback).

`index.html` (the source is `ui/index.html`, not `ui/public/`) is rendered as a Go `html/template` with custom delimiters `/[[ ... ]]`. Vite's build `base` is `"/[[.RootPath]]/"`, so every URL Vite writes into `index.html` (the script, favicons, manifest) carries that placeholder. Write those URLs in the source as plain root paths (`/favicon.ico`) and Vite adds the base. The template also sets `window.FLAG_ROOT_PATH`, `FLAG_PROMETHEUS_SERVER_ADDRESS` and `FLAG_READ_ONLY`, and `ui/src/parseFlags.ts` turns them into `window.ROOT_PATH` etc. To pass a new server option to the UI, add it to the template data in `static.go`, to `ui/index.html`, to `parseFlags.ts` and to `global.d.ts`. The dev server serves `index.html` unrendered, so `parseFlags.ts` treats any flag still starting with `/[[` as unset (root path `""`).

Only `index.html` gets the real root path. URLs inside the JS or CSS bundle are never rendered, so `experimental.renderBuiltUrl` in `vite.config.mts` makes them relative to the file that holds them (`new URL("x.woff2", import.meta.url)` in JS). Asset files imported from JS or CSS therefore load under any root path. For the same reason the build is one JS file (`codeSplitting: false`): don't add lazy routes or dynamic `import()` without first deriving chunk URLs from `window.ROOT_PATH`. `TestEmbeddedUIBundle` in `static_test.go` checks the committed `ui/build` for both rules. `ui/src/fonts.ts` imports the Roboto woff2 files and injects the `@font-face` rules itself, because `@fontsource`'s CSS would also ship a `.woff` fallback for every file. The UI must make no requests outside its own origin.

**UI styling.** Every view and component uses `@mui/material` 9 (Emotion; `sx`/`styled`, no `makeStyles`, no JSS). Every colour, font family, radius, spacing unit and breakpoint lives in `ui/src/theme/tokens.ts`, and `theme/index.ts` builds the MUI theme from them; no component writes a hex/rgba colour or a non-zero radius. App-specific values that are the same in both modes (drawer width, radii in px, the light tooltip, chart colours) are on `theme.shell`; mode-dependent ones are palette entries (`background.subtle`, `outlinedBorder`), usable as sx paths. In `sx`, a numeric `borderRadius` is multiplied by `shape.borderRadius`, so write shell radii as `` `${theme.shell.xRadius}px` ``. The UI still copies upstream v0.7.2's Material-UI v4 look: where MUI 9's defaults differ for every use (Alert colours, Tooltip size, small IconButton padding, dark Paper), the v4 value is a `components` override in `theme/index.ts`; otherwise it is written next to the component, with a comment saying so. Styles shared by the tables (`taskRowSx`, `countBadgeSx`, `flushAlertSx`, ...) are in `components/tableStyles.ts`.

**React 19.** The root is `createRoot` in `ui/src/index.tsx`, inside `StrictMode`, so on the dev server every effect runs twice on mount (polling fetches twice at first). Don't use `defaultProps` on function components (use default values), and don't put `key` in a props object that gets spread into JSX (`TasksTable` wraps each `renderRow` result in a keyed `Fragment` for this reason).

**UI routing.** React Router 8 in declarative mode, imported from `react-router` (there is no `react-router-dom` any more; TypeScript finds its types only with `"moduleResolution": "bundler"`). `App.tsx` mounts `<BrowserRouter basename={routerBasename(window.ROOT_PATH)}>` with one flat `<Routes>`, and `path="*"` is the 404 page. The route patterns and the `queueDetailsPath`/`taskDetailsPath` helpers in `ui/src/paths.ts` are relative to the basename: the router adds the root path to every `Link` and `navigate()`, so never prefix `window.ROOT_PATH` onto a router path yourself, or it appears twice. Only `api.ts` adds it, because axios is not the router. The basename is the root path plus a trailing slash (`"/monitoring/"`, or `"/"` for an empty root path). The slash keeps the home link at `/monitoring/`, as in v0.7.2: with a basename of `"/monitoring"`, React Router would write links to `/` as `/monitoring`. A page loaded at the bare `/monitoring` lies outside that basename, so `canonicalizeRootURL` in `index.tsx` rewrites the URL to `/monitoring/` before the first render. The apps mount the handler on a `net/http` mux at `/monitoring/`, which already redirects the bare path. Navigate with `useNavigate()` (`navigate(-1)` for back). The queue page keeps its tab in `?status=` and the metrics page its time window in `?end=&duration=`, both read with React Router's `useSearchParams()`, so reload and back/forward restore them. `useParams()` types every param as optional; the views cast to `QueueDetailsRouteParams`/`TaskDetailsRouteParams`, because only their own route renders them.

**UI state.** Two systems while step 1b is in progress. A migrated screen (so far `DashboardView`, `ServersView`, `TaskDetailsView`, `SchedulersView`, `RedisInfoView`, `MetricsView` and the queue page, `TasksView`) calls `useQuery` with a function from `ui/src/api.ts` as its `queryFn`, a key from `ui/src/queryKeys.ts` and `refetchInterval: usePollIntervalMs()` (`hooks/index.tsx`, the Settings poll interval in ms). The cache holds one value per key, so every screen that reads a key uses the same `queryFn` and reshapes the data with `select` (`TaskDetailsView` takes its breadcrumb's queue names from `queryKeys.queues()` this way). `TaskDetailsView` treats a 404 as the task being gone (processed, expired or deleted while viewed): it shows "Task not found" instead of the stale task and stops polling. Never write a key inline: the factory's hierarchy (`["queues", qname, ...]`) is what prefix invalidation after a mutation relies on, and nothing but a queue name may follow `"queues"`. `ui/src/queryClient.ts` holds the shared client: `retry: false` (the next poll is the retry, and the error alert must show after the first failure, as before), `networkMode: "always"` (the default pauses every query while the browser reports offline, even against localhost), a `QueryCache.onError` that logs every failed query to the console, and errors registered as `AxiosError<string>`. Polling pauses while the tab is hidden and refetches on return through Query's defaults (`refetchIntervalInBackground: false`, `refetchOnWindowFocus: true`, `staleTime: 0`); don't override them. A mutation on a queue calls `invalidateQueue(qname)` from `queryClient.ts` once it succeeds, never `invalidateQueries` with its own key: it refetches `["queues", qname, ...]` and also the queue list, because the queue page's banner reads its counts from that list. A key whose parameters the user changes (the metrics window and queue filter) sets `placeholderData: keepPreviousData`, so the old data stays on screen until the new key loads instead of a blank page. When a screen moves to Query, delete its actions, reducer and `store.ts` entry in the same PR, and test the view in a `*.test.tsx` next to it (Vitest, `vi.mock("../api")`, a fresh `QueryClient` per test, `SettingsProvider` instead of a Redux store; add a Redux `Provider` only with the slices the view may still read).

State that doesn't come from the server lives in two React contexts, not Redux. `ui/src/settings.tsx`: `SettingsProvider` (in `index.tsx`) holds the Settings page's choices plus drawer, rows per page and dashboard chart range; read them with `useSettings()`, change them with `useUpdateSettings()({ field: value })`. It saves to localStorage under the old Redux key and format (`asynqmon:state` → `{"settings": {...}}`, `localStorage.ts`), so the field names in `Settings` must not change. `ui/src/notifications.tsx`: `NotificationsProvider` (in `App.tsx`, inside `ThemeProvider`) renders the one bottom-left snackbar; show a message with `useNotify()("Pending task deleted")`, e.g. from a mutation's `onSuccess`/`onError`.

The queue page's queries are hooks in `ui/src/hooks/queueQueries.ts`: `useQueues`/`useQueueInfo` (the queue list, which feeds the banner, the tab counts and the breadcrumb), `useTasksPage` (one page of one state's list, or of one aggregation group, with `placeholderData: keepPreviousData` so a page change never flashes an empty table) and `useGroups`. Task tables for every state share `components/TasksTable.tsx`, which owns the page and calls `useTasksPage`; the tables differ only through `taskState`, `columns` and `renderRow`.

Task actions are mutations in `ui/src/hooks/taskActions.ts`. `actionFns` maps each state's actions (delete, archive, run, cancel) to their api.ts functions in three forms: `useTaskAction` (one task; `TasksTable` renders each row through a `TaskRow` that owns one, so every row has its own pending state), `useBatchTaskAction` (the selected rows) and `useAllTasksAction` (the ⋯ menu). `TasksTable` builds the toolbar and menu from `taskActionKinds(state)` and passes each row `actionPending` (its own action, or a running batch or all action that covers it), which disables the row's buttons and, on the Active tab, shows "Canceling". No optimistic updates: on success a mutation shows `taskActionMessage` (v0.7.2's exact texts, double space in the aggregating "Run All" one included) and returns `invalidateQueue(qname)` from `onSuccess`, so it stays pending, and its buttons disabled, until the list has refetched. On failure it shows `taskActionErrorMessage` ("Could not delete pending task: <server message>"), logs it, and leaves the queries alone. The tests in `views/TasksView.test.tsx` cover every action × state × form.

The Dashboard reads the queue list through `useQueues()` and the daily stats through `queryKeys.queueStats()`, which does not poll: today's counts come from the polled queue list (`withTodayFrom`), and the stats refetch when the set of queue names changes. Pause, resume and delete are one `useMutation` in `DashboardView.tsx` (`useQueueActions`): `onSuccess` notifies (`Queue "x" paused`) and returns `invalidateQueue(qname)`, `onError` notifies `Could not pause queue "x": <server message>`, and the queue stays in `pendingQueues` (buttons disabled) until the refetched list arrives. Delete still goes through `DeleteQueueConfirmationDialog`, now a plain component.

No screen reads Redux any more. `store.ts` is an empty store (a no-op reducer), kept with its `Provider` in `index.tsx` and the Redux dependencies until #27 removes them.

**Binary (`cmd/asynqmon`).** Parses flags, each with an env-var fallback, into `Config`. `makeRedisConnOpt` chooses cluster nodes, then `--redis-url` (also handles `redis-sentinel://`), then addr/db/password. It wraps the library handler with CORS and logging middleware, and optionally mounts a Prometheus `/metrics` exporter from `asynq/x/metrics`.

**Version coupling.** The asynqmon minor version tracks the asynq minor version (README compatibility table: asynq 0.23.x ↔ asynqmon 0.7.x). `go.mod` pins asynq v0.24.1 and go-redis v9.

## Agent skills

### Issue tracker

GitHub Issues on `mintaq/asynqmon` (the fork, never upstream `hibiken/asynqmon`), via `gh`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root, created only when first needed. See `docs/agents/domain.md`.
