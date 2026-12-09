# 2. Credentials and a stateless signed session cookie

Status: accepted (2026-12-08). Tracking: #35.

## Context

asynqmon has no authentication: whoever can reach the handler can delete queues and tasks, and `ReadOnly` only removes the ability to change things. Every deployment has to put protection in front of it. The only Operator of this fork's console is its owner. asynqmon is used both as an embedded library and as the `cmd/asynqmon` binary, so protection in front of one deployment (Traefik `basicAuth`) does not reach the others.

## Decision

- The library gains optional Credentials: `Options.Username` and `Options.Password`, both plaintext. Setting both turns protection on. Setting only one makes `New()` panic, so a missing env var cannot leave the console open without anyone noticing. The binary maps `--auth-username`/`--auth-password` (env `AUTH_USERNAME`/`AUTH_PASSWORD`) onto them. A bare `USERNAME` env var is already set by some operating systems and shells.
- `POST /api/login` checks the Credentials with a constant-time comparison and waits about one second after a failed attempt. There is no lockout, because locking the single account would let an attacker lock out the Operator. On success it sets a cookie that carries an expiry and an HMAC-SHA256 signature over it. The cookie is `HttpOnly`, `SameSite=Strict` and scoped to `RootPath`, and it is `Secure` only when the request arrived over HTTPS (`r.TLS` or `X-Forwarded-Proto: https`).
- Every `/api` route except login requires a valid cookie. The static UI bundle stays public. Auth runs before, and independently of, `ReadOnly`.
- By default the HMAC key is 32 random bytes generated in `New()`. Sessions last a fixed 24 hours and do not slide. `POST /api/logout` only clears the cookie.
- Amended 2026-12-09: the optional `Options.SessionSecret` (binary: `--auth-session-secret`, env `AUTH_SESSION_SECRET`) replaces the random key. The key is then HMAC-SHA256 of the Credentials' hashes under the secret, so replicas given the same secret and Credentials accept each other's Sessions, and changing the password ends the Sessions signed before. The secret must be at least 32 bytes and needs the Credentials; otherwise `New` panics, as for half the Credentials. The trigger was a deployment with five replicas behind one load balancer: a login landed on one replica, the next API call on another, which answered 401, and the login screen came back in a loop.
- Amended 2026-12-09: the optional `Options.SecureCookie` (binary: `--auth-secure-cookie`, env `AUTH_SECURE_COOKIE`) makes the cookie `Secure` on every response, whatever `r.TLS` and `X-Forwarded-Proto` say; without it the detection above stays. Like `SessionSecret`, it needs the Credentials, or `New` panics. It is opt-in because a `Secure` default would break login for consoles reached over plain HTTP on a host that is not localhost (an internal IP, a docker-compose host name), which works today. The trigger (#61) was a deployment behind a TLS-terminating CDN in front of an Envoy ingress: Envoy hands on `X-Forwarded-Proto: http`, so the cookie went out without `Secure` although every Operator reaches the console over HTTPS, and the browser would also send it on a plain `http://` request to the host.

## Considered options

- **Signing every request with HMAC (SigV4-style).** The browser would have to hold the signing key in JavaScript, which over TLS gives no protection beyond a signed `HttpOnly` cookie, at far more complexity.
- **Deriving the secret from the password.** Sessions would survive restarts, but anyone holding one cookie could brute-force the password offline.
- **Reverse-proxy `basicAuth` only.** Zero code, but it covers only deployments behind Traefik and offers no login screen or logout.

## Consequences

- Without a `SessionSecret`, every restart or deploy logs the Operator out, and the cookie from one replica is rejected by another. A deployment with more than one replica must set one.
- With a `SessionSecret`, a leaked cookie also survives restarts. Changing the secret (or the password) is then how to end every Session at once.
- With `SecureCookie`, a console reached over plain HTTP on a host other than localhost cannot log in: the browser drops a `Secure` cookie set over HTTP, so every API call gets 401 and the login screen comes back. Set it only where the console is reached over HTTPS alone.
- There is no per-session revocation. A leaked cookie works until it expires, and restarting the process revokes every Session at once.
- The binary's Prometheus exporter `/metrics` stays unauthenticated. It sits outside the library handler and is scraped by a machine.
- The UI learns that auth is on from a template flag (`FLAG_AUTH_ENABLED`). The flag only shapes the UI; the server enforces access.
- In development, the Vite dev server proxies `/api`, so the cookie is same-origin and the binary's CORS settings do not change.
