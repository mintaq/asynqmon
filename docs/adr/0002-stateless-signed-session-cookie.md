# 2. Credentials and a stateless signed session cookie

Status: accepted (2026-12-08). Tracking: #35.

## Context

asynqmon has no authentication: whoever can reach the handler can delete queues and tasks, and `ReadOnly` only removes the ability to change things. Every deployment has to put protection in front of it. The only Operator of this fork's console is its owner. asynqmon is used both as an embedded library and as the `cmd/asynqmon` binary, so protection in front of one deployment (Traefik `basicAuth`) does not reach the others.

## Decision

- The library gains optional Credentials: `Options.Username` and `Options.Password`, both plaintext. Setting both turns protection on. Setting only one makes `New()` panic, so a missing env var cannot leave the console open without anyone noticing. The binary maps `--auth-username`/`--auth-password` (env `AUTH_USERNAME`/`AUTH_PASSWORD`) onto them. A bare `USERNAME` env var is already set by some operating systems and shells.
- `POST /api/login` checks the Credentials with a constant-time comparison and waits about one second after a failed attempt. There is no lockout, because locking the single account would let an attacker lock out the Operator. On success it sets a cookie that carries an expiry and an HMAC-SHA256 signature over it. The cookie is `HttpOnly`, `SameSite=Strict` and scoped to `RootPath`, and it is `Secure` only when the request arrived over HTTPS (`r.TLS` or `X-Forwarded-Proto: https`).
- Every `/api` route except login requires a valid cookie. The static UI bundle stays public. Auth runs before, and independently of, `ReadOnly`.
- The HMAC secret is 32 random bytes generated in `New()`, and no option configures it. Sessions last a fixed 24 hours and do not slide. `POST /api/logout` only clears the cookie.

## Considered options

- **Signing every request with HMAC (SigV4-style).** The browser would have to hold the signing key in JavaScript, which over TLS gives no protection beyond a signed `HttpOnly` cookie, at far more complexity.
- **Deriving the secret from the password.** Sessions would survive restarts, but anyone holding one cookie could brute-force the password offline.
- **Reverse-proxy `basicAuth` only.** Zero code, but it covers only deployments behind Traefik and offers no login screen or logout.

## Consequences

- Every restart or deploy logs the Operator out, and the cookie from one replica is rejected by another. If that hurts, an optional `SessionSecret` can be added without breaking anything.
- There is no per-session revocation. A leaked cookie works until it expires, and restarting the process revokes every Session at once.
- The binary's Prometheus exporter `/metrics` stays unauthenticated. It sits outside the library handler and is scraped by a machine.
- The UI learns that auth is on from a template flag (`FLAG_AUTH_ENABLED`). The flag only shapes the UI; the server enforces access.
- In development, the Vite dev server proxies `/api`, so the cookie is same-origin and the binary's CORS settings do not change.
