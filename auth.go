package asynqmon

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"time"
)

// Credentials and a stateless signed session cookie.
// See docs/adr/0002-stateless-signed-session-cookie.md.

const (
	// sessionCookieName is the cookie that carries the Session.
	sessionCookieName = "asynqmon_session"
	// sessionLifetime is how long a Session lasts. It does not slide.
	sessionLifetime = 24 * time.Hour
	// defaultLoginFailureDelay is the wait before answering a failed login.
	defaultLoginFailureDelay = time.Second
	// maxLoginBodyBytes bounds the login request body, far above any real
	// pair of Credentials.
	maxLoginBodyBytes = 64 << 10
	// minSessionSecretLen is the shortest Options.SessionSecret New accepts:
	// as many bytes as the HMAC-SHA256 key it stands in for.
	minSessionSecretLen = 32
)

// sessionAuth checks the Credentials and signs and verifies Sessions.
type sessionAuth struct {
	// SHA-256 of the Credentials, so the comparison is constant-time
	// whatever the lengths of the values tried.
	username, password [sha256.Size]byte
	secret             []byte // HMAC-SHA256 key, see sessionKey
	cookiePath         string
	secureCookie       bool // every cookie is Secure, whatever the request says
	now                func() time.Time
	failureDelay       time.Duration
}

// newSessionAuth returns the auth for opts, or nil when opts has no
// Credentials. It panics when only one of Username and Password is set, so a
// missing env var cannot leave the console open without anyone noticing, and
// for the same reason when SessionSecret is set without them or is too short,
// or SecureCookie without them.
func newSessionAuth(opts Options, env handlerEnv) *sessionAuth {
	if opts.Username == "" && opts.Password == "" {
		if opts.SessionSecret != "" {
			panic("asynqmon.New: SessionSecret is set but Username and Password are not")
		}
		if opts.SecureCookie {
			panic("asynqmon.New: SecureCookie is set but Username and Password are not")
		}
		return nil
	}
	if opts.Username == "" || opts.Password == "" {
		panic("asynqmon.New: Username and Password must be set together; only one of them is set")
	}
	if opts.SessionSecret != "" && len(opts.SessionSecret) < minSessionSecretLen {
		panic("asynqmon.New: SessionSecret must be at least " + strconv.Itoa(minSessionSecretLen) + " bytes long")
	}
	cookiePath := opts.RootPath
	if cookiePath == "" {
		cookiePath = "/"
	}
	return &sessionAuth{
		username:     sha256.Sum256([]byte(opts.Username)),
		password:     sha256.Sum256([]byte(opts.Password)),
		secret:       sessionKey(opts),
		cookiePath:   cookiePath,
		secureCookie: opts.SecureCookie,
		now:          env.now,
		failureDelay: env.loginFailureDelay,
	}
}

// sessionKey returns the HMAC key Sessions are signed with. Without a
// SessionSecret it is random, so only this process accepts its Sessions.
// With one it is derived from the secret and the Credentials, so every
// replica given the same three accepts the others' Sessions, and changing
// the password ends the Sessions signed before. Anyone holding a cookie
// still needs the secret to test password guesses against it.
func sessionKey(opts Options) []byte {
	if opts.SessionSecret == "" {
		key := make([]byte, sha256.Size)
		if _, err := rand.Read(key); err != nil {
			panic("asynqmon.New: cannot generate the session secret: " + err.Error())
		}
		return key
	}
	u := sha256.Sum256([]byte(opts.Username))
	p := sha256.Sum256([]byte(opts.Password))
	m := hmac.New(sha256.New, []byte(opts.SessionSecret))
	m.Write([]byte("asynqmon session key v1\x00"))
	m.Write(u[:])
	m.Write(p[:])
	return m.Sum(nil)
}

// credentialsMatch compares both values in constant time, and always both,
// so the time taken does not tell which one was wrong.
func (a *sessionAuth) credentialsMatch(username, password string) bool {
	u := sha256.Sum256([]byte(username))
	p := sha256.Sum256([]byte(password))
	userOK := subtle.ConstantTimeCompare(u[:], a.username[:])
	passOK := subtle.ConstantTimeCompare(p[:], a.password[:])
	return userOK&passOK == 1
}

// sign returns the cookie value for a Session that ends at expiry:
// the expiry in Unix seconds, a dot, and the HMAC of the expiry.
func (a *sessionAuth) sign(expiry time.Time) string {
	payload := strconv.FormatInt(expiry.Unix(), 10)
	return payload + "." + base64.RawURLEncoding.EncodeToString(a.mac(payload))
}

func (a *sessionAuth) mac(payload string) []byte {
	m := hmac.New(sha256.New, a.secret)
	m.Write([]byte(payload))
	return m.Sum(nil)
}

// valid reports whether value is a Session this process signed and that has
// not expired. The signature is checked first: nothing in an unsigned value
// is read.
func (a *sessionAuth) valid(value string) bool {
	payload, sig, ok := strings.Cut(value, ".")
	if !ok {
		return false
	}
	got, err := base64.RawURLEncoding.DecodeString(sig)
	if err != nil || !hmac.Equal(got, a.mac(payload)) {
		return false
	}
	expiry, err := strconv.ParseInt(payload, 10, 64)
	if err != nil {
		return false
	}
	return a.now().Before(time.Unix(expiry, 0))
}

// secure reports whether r arrived over HTTPS, directly or through a proxy.
func secure(r *http.Request) bool {
	if r.TLS != nil {
		return true
	}
	// A chain of proxies may list several protocols; the first is the client's.
	proto, _, _ := strings.Cut(r.Header.Get("X-Forwarded-Proto"), ",")
	return strings.EqualFold(strings.TrimSpace(proto), "https")
}

func (a *sessionAuth) setCookie(w http.ResponseWriter, r *http.Request, value string, expires time.Time, maxAge int) {
	http.SetCookie(w, &http.Cookie{
		Name:     sessionCookieName,
		Value:    value,
		Path:     a.cookiePath,
		Expires:  expires,
		MaxAge:   maxAge,
		HttpOnly: true,
		SameSite: http.SameSiteStrictMode,
		Secure:   a.secureCookie || secure(r),
	})
}

type loginRequestBody struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

// handleLogin is POST /api/login. Anyone can reach it, so it reads at most
// maxLoginBodyBytes, and a body it cannot read fails like wrong Credentials.
func (a *sessionAuth) handleLogin(w http.ResponseWriter, r *http.Request) {
	var body loginRequestBody
	err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxLoginBodyBytes)).Decode(&body)
	if err != nil || !a.credentialsMatch(body.Username, body.Password) {
		// No lockout: locking the single Operator out would hand the
		// lock to an attacker. The delay slows guessing instead.
		time.Sleep(a.failureDelay)
		http.Error(w, "invalid username or password", http.StatusUnauthorized)
		return
	}
	expiry := a.now().Add(sessionLifetime)
	a.setCookie(w, r, a.sign(expiry), expiry, int(sessionLifetime/time.Second))
	w.WriteHeader(http.StatusOK)
}

// handleLogout is POST /api/logout. It only clears the cookie: there is no
// per-Session revocation.
func (a *sessionAuth) handleLogout(w http.ResponseWriter, r *http.Request) {
	a.setCookie(w, r, "", time.Unix(0, 0), -1)
	w.WriteHeader(http.StatusOK)
}

// requireSession rejects a request without a valid Session cookie.
func (a *sessionAuth) requireSession(h http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		c, err := r.Cookie(sessionCookieName)
		if err != nil || !a.valid(c.Value) {
			http.Error(w, "login required", http.StatusUnauthorized)
			return
		}
		h.ServeHTTP(w, r)
	})
}
