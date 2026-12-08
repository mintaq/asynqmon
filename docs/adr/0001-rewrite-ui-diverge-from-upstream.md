# 1. Rewrite the UI and let `ui/` diverge from upstream

Status: accepted (2026-12-08). Tracking: #5.

## Context

The UI in `ui/` is still upstream v0.7.2's: Create React App (unmaintained, and it needs `NODE_OPTIONS=--openssl-legacy-provider` on modern Node), React 16, Material-UI v4 with JSS `makeStyles`, react-router-dom v5, and about 6,700 lines of hand-written Redux thunks and reducers. Upstream `hibiken/asynqmon` is rarely active. The only user of this fork's UI is its owner, operating Revotekk apps through the embedded `/monitoring` handler.

## Decision

- Rewrite the UI on current tooling, in three releases that each change one kind of thing:
  - `v0.8.1`: Vite, the latest React, MUI and React Router. The look stays unchanged.
  - `v0.8.2`: Redux is replaced by TanStack Query.
  - `v0.8.3`: a redesign that keeps every screen and URL.
  - _Later amendment: `v0.8.2` went to an unplanned build fix (`go 1.21` in `go.mod`, #39), so Redux → TanStack Query is planned as `v0.8.3` and the redesign as `v0.8.4`._
- Accept that `ui/` no longer tracks upstream. Upstream UI changes will not be merged.
- Keep the Go library API and the REST routes under `/api` compatible with upstream, so that backend fixes can still be taken.
- Keep the version scheme. The asynqmon minor still tracks the asynq minor, and UI releases are patch versions.

## Consequences

- `static.go` changes:
  - It picks Content-Type by file extension, because Vite emits separate CSS.
  - It keeps templating only `index.html`.
- Because only `index.html` is templated, the bundle stays a single chunk with `base: "/[[.RootPath]]/"`. Adding lazy routes later needs runtime asset URLs derived from `window.ROOT_PATH`.
- Comparing this fork with upstream is no longer meaningful for anything under `ui/`.
