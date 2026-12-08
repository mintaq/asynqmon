# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this repo is

A fork of upstream [`hibiken/asynqmon`](https://github.com/hibiken/asynqmon), the web UI for the asynq Redis task queue, forked at upstream v0.7.2 (`d1b8894`). `origin` is `mintaq/asynqmon`. The Go code still behaves exactly like v0.7.2. The UI still looks the same, but its dependencies have been cleaned up (#12): axios 1.x, Roboto bundled instead of loaded from Google Fonts, CRA test scaffolding removed. Upstream history uses `(ui):` for UI-only commits.

- **The module path is `github.com/mintaq/asynqmon`** (`go.mod`, every internal import, the README examples). Upstream code or snippets pasted in still say `hibiken/asynqmon` and need renaming.
- **Releases are Go module tags only**, starting at `v0.8.0`. The README says this fork publishes no binaries or Docker images. Once `proxy.golang.org` has cached a tag, its content is fixed: never delete and re-push a tag, release a new patch version instead. `gh release create --target` needs the full 40-character SHA or a branch name.
- **No app uses the fork yet.** Every Revotekk app (`spf-edd`, `shopify-app-base`, etc.) still requires upstream `github.com/hibiken/asynqmon v0.7.2`. To switch an app, change its import (`internal/core/queue_server.go`, or `internal/queue/monitoring_server.go` in the older repos) and run `go get github.com/mintaq/asynqmon@<tag>` from its `backend/`. The apps embed asynqmon as a library (`asynqmon.New(...)` mounted at `/monitoring`), not as the standalone binary.
- **CI is one workflow, `.github/workflows/ci.yml`**, run on every PR and on push to `master`. The `go` job builds and tests with the latest stable Go (not `go.mod`'s stale `go 1.16`). The `ui` job runs `yarn install --frozen-lockfile` and `yarn build`, then fails if `ui/build` differs from the committed copy. The Node version for CI and local work is in `.nvmrc` at the repo root, which CI reads with `node-version-file`. The Dockerfile ignores it and installs Alpine's `nodejs`.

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

UI, from `ui/` (Create React App, React 16, Redux Toolkit, Material-UI v4, TypeScript 4.2):

```bash
yarn install
yarn start        # dev server on :3000; calls the API at http://localhost:8080 (run the Go binary alongside)
yarn build        # production bundle into ui/build (there is no UI test suite yet)
```

`ui/node_modules` is not installed by default. Use the Node version in `.nvmrc`. `yarn build` needs `NODE_OPTIONS=--openssl-legacy-provider` (CI and the Dockerfile set it) because react-scripts 5's webpack hashes with md4, which modern Node's OpenSSL rejects with `ERR_OSSL_EVP_UNSUPPORTED`. Rebuilding unchanged sources gives a byte-identical `ui/build`.

## Manual testing

There are no UI tests. A UI change is checked by hand against seeded data, using `docs/manual-testing.md` (every route and action, read-only mode, with and without Prometheus). The result is compared with the v0.7.2 screenshots in `docs/screenshots/baseline/`.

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
- `/api/redis_info` is registered only for `*redis.Client` or `*redis.ClusterClient`, so other `RedisConnOpt` types get no route.

**UI embedding and runtime config.** `//go:embed ui/build/*` bakes the built bundle into the Go package, so `ui/build/` is **committed** and must be rebuilt and committed together with any UI source change. Otherwise the binary and library consumers serve the old UI. CI fails a PR that forgets. Everything outside `/api` falls through to `uiAssetsHandler` (`static.go`). It serves files from the embed FS and renders `index.html` for any unknown path (SPA fallback).

`index.html` is rendered as a Go `html/template` with custom delimiters `/[[ ... ]]`, because webpack escapes `{`. `package.json`'s `"homepage": "/[[.RootPath]]"` makes CRA write that placeholder into every asset URL. The template sets `window.FLAG_ROOT_PATH`, `FLAG_PROMETHEUS_SERVER_ADDRESS` and `FLAG_READ_ONLY`, and `ui/src/parseFlags.ts` turns them into `window.ROOT_PATH` etc. To pass a new server option to the UI, add it to the template data in `static.go`, to `ui/public/index.html`, to `parseFlags.ts` and to `global.d.ts`. `FLAG_ROOT_PATH` has a second reader, `publicPath.ts`, which runs before `parseFlags.ts`.

Only `index.html` gets the real root path. Any URL webpack writes into the JS or CSS bundle keeps the literal `/[[.RootPath]]/`, so `ui/src/publicPath.ts` (imported first in `index.tsx`) sets `__webpack_public_path__` from `window.FLAG_ROOT_PATH` at runtime. Asset files imported from JS therefore resolve correctly. Don't import a CSS file that references assets (for example `@fontsource/*/400.css`): CRA extracts it with the placeholder baked into `url()`. That is why `ui/src/fonts.ts` imports the Roboto woff2 files and injects the `@font-face` rules itself. The UI must make no requests outside its own origin.

**UI state.** Redux Toolkit with hand-written thunks: `ui/src/api.ts` (axios calls, one per route) → `actions/*Actions.ts` (thunks that dispatch BEGIN/SUCCESS/ERROR action types) → `reducers/*Reducer.ts` → `views/*View.tsx` and `components/`. Task tables for every state share `components/TasksTable.tsx` and differ only through `renderRow` and the optional action props.

**Binary (`cmd/asynqmon`).** Parses flags, each with an env-var fallback, into `Config`. `makeRedisConnOpt` chooses cluster nodes, then `--redis-url` (also handles `redis-sentinel://`), then addr/db/password. It wraps the library handler with CORS and logging middleware, and optionally mounts a Prometheus `/metrics` exporter from `asynq/x/metrics`.

**Version coupling.** The asynqmon minor version tracks the asynq minor version (README compatibility table: asynq 0.23.x ↔ asynqmon 0.7.x). `go.mod` pins asynq v0.24.1 and go-redis v9.

## Agent skills

### Issue tracker

GitHub Issues on `mintaq/asynqmon` (the fork, never upstream `hibiken/asynqmon`), via `gh`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root, created only when first needed. See `docs/agents/domain.md`.
