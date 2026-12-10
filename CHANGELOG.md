# Changelog

All notable changes to this project will be documented in this file.

The format is based on ["Keep a Changelog"](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.9.3] - 2026-12-10

### Fixed

- (ui): The Dashboard's "Queue size by state" chart no longer cuts off the start of long queue names. Its name axis fits the longest name, up to about 25 characters; a longer name is cut at its end with an ellipsis and shows whole on hover. The queue size and "today" charts list the queues in the queue table's order, and follow it when a column header re-sorts the table (#64)

## [0.9.2] - 2026-12-09

### Added

- (pkg): Added `Options.SessionSecret`. Replicas given the same secret and credentials accept each other's sessions, so a console behind a load balancer no longer sends the Operator back to the login screen on every request that reaches another replica, and sessions survive restarts. Changing the password or the secret ends every session. It must be at least 32 bytes and needs `Username` and `Password`; otherwise `New` panics. Without it, sessions are signed with a random key per process, as before (#60)
- (cmd): Added the `--auth-session-secret` flag (env `AUTH_SESSION_SECRET`) (#60)
- (pkg): Added `Options.SecureCookie`. When set, the session cookie is `Secure` on every response, so a console served over HTTPS through proxies that do not pass `X-Forwarded-Proto: https` through (a TLS-terminating CDN in front of an Envoy ingress, say) no longer sends it without `Secure`. It needs `Username` and `Password`; otherwise `New` panics. Without it, `Secure` still follows `r.TLS` and `X-Forwarded-Proto`, as before (#61)
- (cmd): Added the `--auth-secure-cookie` flag (env `AUTH_SECURE_COOKIE`) (#61)

## [0.9.1] - 2026-12-09

### Fixed

- (ui): The Dashboard charts move each bar to its new value over 400ms on every poll instead of jumping there, except with `prefers-reduced-motion`. Their count axes write compact labels (`4M`, `250K`, `1.25M`), so millions are no longer cut off (#58)

## [0.9.0] - 2026-12-09

Version 0.9 works with asynq v0.26. The fork's 0.8.x releases are described in their [GitHub release notes](https://github.com/mintaq/asynqmon/releases).

### Changed

- (pkg): Requires asynq v0.26.0, go-redis v9.24.1 and Go 1.26. `go get` raises a consumer's versions to these. The REST API and its JSON are unchanged (#42)
- (cmd): The CORS preflight answers 204 instead of 200, and `/metrics` follows client_golang v1.25's default Go and process collectors (#42)

### Added

- (ui): The Servers page opens on a queue × host grid of busy and total workers; the previous table is at `?view=table` (#37)
- (pkg): Added `Options.Username` and `Options.Password`. Setting both puts a login screen in front of the UI: every `/api` route except `POST /api/login` then needs a session cookie signed with HMAC-SHA256, valid for 24 hours, and `POST /api/logout` clears it. Setting only one makes `New` panic. Both fields are optional, so existing code builds and behaves as before (#35)
- (cmd): Added the `--auth-username` and `--auth-password` flags (env `AUTH_USERNAME`, `AUTH_PASSWORD`). The `/metrics` exporter stays without login (#35)
- (ui): Added the login screen, shown at the current URL whenever the API answers 401, and a Log out button in the sidebar when credentials are set (#35)

## [0.7.0] - 2022-04-11

Version 0.7 added support for [Task Aggregation](https://github.com/hibiken/asynq/wiki/Task-aggregation) feature

### Added
 
- (ui): Added tasks view to show aggregated tasks

## [0.6.1] - 2022-03-17

### Fixed
- (ui): Show metrics link in sidebar when --prometheus-addr flag is provided

## [0.6.0] - 2022-03-02

### Added

- (cmd): Added `--read-only` flag to specify read-only mode
- (pkg): Added `Options.ReadOnly` to restrict user to view-only mode
- (ui): Hide action buttons in read-only mode
- (ui): Display queue latency in dashboard page and queue detail page.
- (ui): Added copy-to-clipboard button for task ID in tasks list-view page.
- (ui): Use logo image in the appbar (thank you @koddr!)

### Fixed
- (ui): Pagination in ActiveTasks table is fixed

## [0.5.0] - 2021-12-19

Version 0.5 added support for [Prometheus](https://prometheus.io/) integration.

- (cmd): Added `--enable-metrics-exporter` option to export queue metrics.
- (cmd): Added `--prometheus-addr` to enable metrics view in Web UI.
- (pkg): Added `Options.PrometheusAddress` to enable metrics view in Web UI.

## [0.4.0] - 2021-11-06

- Added "completed" state
- Updated to be compatible with asynq v0.19

## [0.3.2] - 2021-10-22

- (ui): Fixed build

## [0.3.1] - 2021-10-21

### Added

- (cmd): Added --max-payload-length to allow specifying number of characters displayed for payload, defaults to 200 chars
- (pkg): DefaultPayloadFormatter is now exported from the package

## [0.3.0]

### Changed

- Asynqmon is now a go package that can be imported to other projects!

## [0.2.1]

### Addded

- Task details view is added
- Search by task ID feature is added

## [0.2]

### Changed

- Updated to depend on asynq 0.18

## [0.1.0-beta1] - 2021-01-31

Initial Beta Release 🎉
