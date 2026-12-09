package asynqmon

import (
	"crypto/tls"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"
	"time"

	"github.com/hibiken/asynq"
)

const (
	testUsername = "operator"
	testPassword = "correct horse battery staple"
)

// testClock is a clock the test moves by hand.
type testClock struct{ t time.Time }

func (c *testClock) now() time.Time { return c.t }

// newAuthHandler returns a handler with Credentials set, a fake UI and a
// clock the test controls. Redis is unreachable: a request that gets past
// auth fails later, never with 401.
func newAuthHandler(t *testing.T, opts Options, clock *testClock) *HTTPHandler {
	t.Helper()
	opts.RedisConnOpt = asynq.RedisClientOpt{Addr: "127.0.0.1:0"}
	if opts.Username == "" && opts.Password == "" {
		opts.Username, opts.Password = testUsername, testPassword
	}
	h := newHTTPHandler(opts, handlerEnv{
		ui:  fstest.MapFS{"index.html": {Data: []byte(fakeIndexHTML)}},
		now: clock.now,
	})
	t.Cleanup(func() { h.Close() })
	return h
}

func serve(h http.Handler, r *http.Request) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, r)
	return rec
}

func loginRequest(path, username, password string) *http.Request {
	body, _ := json.Marshal(map[string]string{"username": username, "password": password})
	r := httptest.NewRequest(http.MethodPost, path, strings.NewReader(string(body)))
	r.Header.Set("Content-Type", "application/json")
	return r
}

// login logs in with the test Credentials and returns the session cookie.
func login(t *testing.T, h http.Handler, rootPath string) *http.Cookie {
	t.Helper()
	rec := serve(h, loginRequest(rootPath+"/api/login", testUsername, testPassword))
	if rec.Code != http.StatusOK {
		t.Fatalf("login: status %d, body %q", rec.Code, rec.Body.String())
	}
	c := sessionCookie(rec)
	if c == nil {
		t.Fatalf("login: no %s cookie in %v", sessionCookieName, rec.Result().Cookies())
	}
	return c
}

func sessionCookie(rec *httptest.ResponseRecorder) *http.Cookie {
	for _, c := range rec.Result().Cookies() {
		if c.Name == sessionCookieName {
			return c
		}
	}
	return nil
}

func apiRequest(method, path string, c *http.Cookie) *http.Request {
	r := httptest.NewRequest(method, path, nil)
	if c != nil {
		r.AddCookie(&http.Cookie{Name: c.Name, Value: c.Value})
	}
	return r
}

func TestAPIRequiresSessionAfterLogin(t *testing.T) {
	clock := &testClock{t: time.Date(2026, 12, 9, 10, 0, 0, 0, time.UTC)}
	h := newAuthHandler(t, Options{}, clock)

	if rec := serve(h, apiRequest(http.MethodGet, "/api/queues", nil)); rec.Code != http.StatusUnauthorized {
		t.Fatalf("GET /api/queues without a cookie: status %d, want 401", rec.Code)
	}

	c := login(t, h, "")
	if rec := serve(h, apiRequest(http.MethodGet, "/api/queues", c)); rec.Code == http.StatusUnauthorized {
		t.Fatalf("GET /api/queues with the session cookie: status 401, want it past auth")
	}
}

// A Session cookie is rejected once it expires, when any byte of it changes,
// and when another process (another secret) signed it.
func TestAPIRejectsInvalidSessionCookie(t *testing.T) {
	start := time.Date(2026, 12, 9, 10, 0, 0, 0, time.UTC)

	t.Run("expired", func(t *testing.T) {
		clock := &testClock{t: start}
		h := newAuthHandler(t, Options{}, clock)
		c := login(t, h, "")

		clock.t = start.Add(24*time.Hour - time.Second)
		if rec := serve(h, apiRequest(http.MethodGet, "/api/queues", c)); rec.Code == http.StatusUnauthorized {
			t.Fatalf("a second before expiry: status 401, want it past auth")
		}
		clock.t = start.Add(24 * time.Hour)
		if rec := serve(h, apiRequest(http.MethodGet, "/api/queues", c)); rec.Code != http.StatusUnauthorized {
			t.Fatalf("at expiry: status %d, want 401", rec.Code)
		}
	})

	t.Run("tampered", func(t *testing.T) {
		clock := &testClock{t: start}
		h := newAuthHandler(t, Options{}, clock)
		c := login(t, h, "")

		expiry, sig, _ := strings.Cut(c.Value, ".")
		for _, value := range []string{
			"99" + expiry + "." + sig,              // a later expiry, the same signature
			expiry + "." + sig[:len(sig)-2] + "AA", // another signature
			expiry + ".",
			expiry,
			"",
		} {
			forged := &http.Cookie{Name: sessionCookieName, Value: value}
			if rec := serve(h, apiRequest(http.MethodGet, "/api/queues", forged)); rec.Code != http.StatusUnauthorized {
				t.Errorf("cookie %q: status %d, want 401", value, rec.Code)
			}
		}
	})

	t.Run("signed by another secret", func(t *testing.T) {
		clock := &testClock{t: start}
		other := newAuthHandler(t, Options{}, clock)
		c := login(t, other, "")

		h := newAuthHandler(t, Options{}, clock)
		if rec := serve(h, apiRequest(http.MethodGet, "/api/queues", c)); rec.Code != http.StatusUnauthorized {
			t.Fatalf("cookie from another handler: status %d, want 401", rec.Code)
		}
	})
}

const testSessionSecret = "0123456789abcdef0123456789abcdef" // 32 bytes

// Replicas given the same SessionSecret and Credentials accept each other's
// Sessions; a different secret or password, or no secret, does not.
func TestSessionSecretSharesSessionsAcrossHandlers(t *testing.T) {
	clock := &testClock{t: time.Date(2026, 12, 9, 10, 0, 0, 0, time.UTC)}
	withSecret := Options{SessionSecret: testSessionSecret}
	c := login(t, newAuthHandler(t, withSecret, clock), "")

	for _, tc := range []struct {
		name   string
		opts   Options
		accept bool
	}{
		{"same secret and Credentials", withSecret, true},
		{"another secret", Options{SessionSecret: strings.Repeat("x", 32)}, false},
		{"no secret", Options{}, false},
		{"another password", Options{SessionSecret: testSessionSecret, Username: testUsername, Password: "a new password"}, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			h := newAuthHandler(t, tc.opts, clock)
			rec := serve(h, apiRequest(http.MethodGet, "/api/queues", c))
			if got := rec.Code != http.StatusUnauthorized; got != tc.accept {
				t.Errorf("cookie from the first handler: status %d, accepted = %v, want %v", rec.Code, got, tc.accept)
			}
		})
	}
}

// A SessionSecret that is too short, or set without Credentials, is a
// mistake New refuses rather than a console left open or weakly signed.
func TestNewPanicsOnBadSessionSecret(t *testing.T) {
	for _, tc := range []struct {
		opts Options
		want string
	}{
		{Options{Username: testUsername, Password: testPassword, SessionSecret: testSessionSecret[:31]}, "at least 32 bytes"},
		{Options{SessionSecret: testSessionSecret}, "Username and Password are not"},
	} {
		func() {
			defer func() {
				r := recover()
				if r == nil {
					t.Errorf("New with SessionSecret of %d bytes did not panic", len(tc.opts.SessionSecret))
					return
				}
				if msg, _ := r.(string); !strings.Contains(msg, tc.want) {
					t.Errorf("New panicked with %v, want it to say %q", r, tc.want)
				}
			}()
			tc.opts.RedisConnOpt = asynq.RedisClientOpt{Addr: "127.0.0.1:0"}
			New(tc.opts).Close()
		}()
	}
}

// SecureCookie without Credentials would do nothing, so New treats it as a
// misconfiguration, as it does SessionSecret.
func TestNewPanicsOnSecureCookieWithoutCredentials(t *testing.T) {
	defer func() {
		r := recover()
		if r == nil {
			t.Fatal("New with SecureCookie and no Credentials did not panic")
		}
		if msg, _ := r.(string); !strings.Contains(msg, "SecureCookie is set but Username and Password are not") {
			t.Errorf("New panicked with %v, want it to name SecureCookie", r)
		}
	}()
	New(Options{RedisConnOpt: asynq.RedisClientOpt{Addr: "127.0.0.1:0"}, SecureCookie: true}).Close()
}

// A wrong username or password gets a 401 with one message for both, after
// the failure delay, and no cookie.
func TestLoginRejectsWrongCredentials(t *testing.T) {
	const delay = 50 * time.Millisecond
	for _, secureCookie := range []bool{false, true} {
		h := newHTTPHandler(Options{
			RedisConnOpt: asynq.RedisClientOpt{Addr: "127.0.0.1:0"},
			Username:     testUsername,
			Password:     testPassword,
			SecureCookie: secureCookie,
		}, handlerEnv{ui: fstest.MapFS{}, now: time.Now, loginFailureDelay: delay})
		t.Cleanup(func() { h.Close() })

		for _, tc := range []struct{ username, password string }{
			{testUsername, "wrong"},
			{"wrong", testPassword},
			{testUsername, ""},
			{"", ""},
		} {
			name := fmt.Sprintf("SecureCookie=%v, login %q/%q", secureCookie, tc.username, tc.password)
			start := time.Now()
			rec := serve(h, loginRequest("/api/login", tc.username, tc.password))
			if rec.Code != http.StatusUnauthorized {
				t.Errorf("%s: status %d, want 401", name, rec.Code)
			}
			if got := strings.TrimSpace(rec.Body.String()); got != "invalid username or password" {
				t.Errorf("%s: body %q, want the generic message", name, got)
			}
			if elapsed := time.Since(start); elapsed < delay {
				t.Errorf("%s: answered after %v, want at least %v", name, elapsed, delay)
			}
			if c := sessionCookie(rec); c != nil {
				t.Errorf("%s: set cookie %v, want none", name, c)
			}
		}
	}
}

// A body that is not a JSON pair of Credentials, or that is far too long to
// be one, is a failed login like any other: same delay, same answer.
func TestLoginRejectsMalformedBody(t *testing.T) {
	const delay = 50 * time.Millisecond
	h := newHTTPHandler(Options{
		RedisConnOpt: asynq.RedisClientOpt{Addr: "127.0.0.1:0"},
		Username:     testUsername,
		Password:     testPassword,
	}, handlerEnv{ui: fstest.MapFS{}, now: time.Now, loginFailureDelay: delay})
	t.Cleanup(func() { h.Close() })

	huge := `{"username":"` + testUsername + `","password":"` + testPassword + `","pad":"` + strings.Repeat("x", 1<<20) + `"}`
	for name, body := range map[string]string{
		"not JSON":   "username=operator",
		"empty":      "",
		"over 64KiB": huge,
	} {
		start := time.Now()
		r := httptest.NewRequest(http.MethodPost, "/api/login", strings.NewReader(body))
		rec := serve(h, r)
		if rec.Code != http.StatusUnauthorized {
			t.Errorf("%s: status %d, want 401", name, rec.Code)
		}
		if got := strings.TrimSpace(rec.Body.String()); got != "invalid username or password" {
			t.Errorf("%s: body %q, want the generic message", name, got)
		}
		if elapsed := time.Since(start); elapsed < delay {
			t.Errorf("%s: answered after %v, want at least %v", name, elapsed, delay)
		}
		if c := sessionCookie(rec); c != nil {
			t.Errorf("%s: set cookie %v, want none", name, c)
		}
	}
}

func TestLoginSetsSessionCookie(t *testing.T) {
	clock := &testClock{t: time.Date(2026, 12, 9, 10, 0, 0, 0, time.UTC)}

	for _, tc := range []struct {
		desc         string
		rootPath     string
		secureCookie bool
		tls          bool
		proto        string
		wantPath     string
		wantSecure   bool
	}{
		{desc: "plain HTTP at the root", wantPath: "/"},
		{desc: "under a root path", rootPath: "/monitoring", wantPath: "/monitoring"},
		{desc: "TLS", tls: true, wantPath: "/", wantSecure: true},
		{desc: "behind an HTTPS proxy", proto: "https", wantPath: "/", wantSecure: true},
		{desc: "behind an HTTP proxy", proto: "http", wantPath: "/"},
		{desc: "SecureCookie over plain HTTP", secureCookie: true, wantPath: "/", wantSecure: true},
		{desc: "SecureCookie behind an HTTP proxy", rootPath: "/monitoring", secureCookie: true, proto: "http", wantPath: "/monitoring", wantSecure: true},
		{desc: "SecureCookie behind an HTTPS proxy", secureCookie: true, proto: "https", wantPath: "/", wantSecure: true},
		{desc: "SecureCookie with TLS", secureCookie: true, tls: true, wantPath: "/", wantSecure: true},
	} {
		t.Run(tc.desc, func(t *testing.T) {
			h := newAuthHandler(t, Options{RootPath: tc.rootPath, SecureCookie: tc.secureCookie}, clock)
			r := loginRequest(tc.rootPath+"/api/login", testUsername, testPassword)
			if tc.tls {
				r.TLS = &tls.ConnectionState{}
			}
			if tc.proto != "" {
				r.Header.Set("X-Forwarded-Proto", tc.proto)
			}
			rec := serve(h, r)
			if rec.Code != http.StatusOK {
				t.Fatalf("login: status %d, want 200", rec.Code)
			}
			c := sessionCookie(rec)
			if c == nil {
				t.Fatal("login set no session cookie")
			}
			if c.Path != tc.wantPath {
				t.Errorf("Path = %q, want %q", c.Path, tc.wantPath)
			}
			if !c.HttpOnly {
				t.Error("HttpOnly is off")
			}
			if c.SameSite != http.SameSiteStrictMode {
				t.Errorf("SameSite = %v, want Strict", c.SameSite)
			}
			if c.Secure != tc.wantSecure {
				t.Errorf("Secure = %v, want %v", c.Secure, tc.wantSecure)
			}
			if c.MaxAge != 24*60*60 {
				t.Errorf("Max-Age = %d, want 24 hours", c.MaxAge)
			}
			if rec := serve(h, apiRequest(http.MethodGet, tc.rootPath+"/api/queues", c)); rec.Code == http.StatusUnauthorized {
				t.Error("the cookie does not get past auth")
			}
		})
	}
}

// Auth runs before read-only mode and independently of it: without a Session
// even a change gets 401, login and logout still work, and with a Session a
// change gets read-only mode's 405.
func TestAuthWithReadOnly(t *testing.T) {
	clock := &testClock{t: time.Date(2026, 12, 9, 10, 0, 0, 0, time.UTC)}
	h := newAuthHandler(t, Options{ReadOnly: true}, clock)

	if rec := serve(h, apiRequest(http.MethodDelete, "/api/queues/default", nil)); rec.Code != http.StatusUnauthorized {
		t.Errorf("DELETE without a cookie: status %d, want 401", rec.Code)
	}
	c := login(t, h, "")
	if rec := serve(h, apiRequest(http.MethodDelete, "/api/queues/default", c)); rec.Code != http.StatusMethodNotAllowed {
		t.Errorf("DELETE with a Session: status %d, want 405", rec.Code)
	}
	if rec := serve(h, apiRequest(http.MethodGet, "/api/queues", c)); rec.Code == http.StatusUnauthorized || rec.Code == http.StatusMethodNotAllowed {
		t.Errorf("GET with a Session: status %d, want it past auth and read-only mode", rec.Code)
	}
	if rec := serve(h, apiRequest(http.MethodPost, "/api/logout", c)); rec.Code != http.StatusOK {
		t.Errorf("logout in read-only mode: status %d, want 200", rec.Code)
	}
}

// Without Credentials nothing changes: the API is open, as before.
func TestNoCredentialsLeavesAPIOpen(t *testing.T) {
	h := newHTTPHandler(Options{
		RedisConnOpt: asynq.RedisClientOpt{Addr: "127.0.0.1:0"},
		ReadOnly:     true,
	}, handlerEnv{ui: fstest.MapFS{"index.html": {Data: []byte(fakeIndexHTML)}}, now: time.Now})
	t.Cleanup(func() { h.Close() })

	if rec := serve(h, apiRequest(http.MethodGet, "/api/queues", nil)); rec.Code == http.StatusUnauthorized {
		t.Errorf("GET /api/queues: status 401, want the API open")
	}
	if rec := serve(h, apiRequest(http.MethodDelete, "/api/queues/default", nil)); rec.Code != http.StatusMethodNotAllowed {
		t.Errorf("DELETE in read-only mode: status %d, want 405", rec.Code)
	}
}

// The UI bundle stays public, and index.html tells it whether auth is on.
func TestUIStaysPublicAndKnowsAuthIsOn(t *testing.T) {
	clock := &testClock{t: time.Date(2026, 12, 9, 10, 0, 0, 0, time.UTC)}
	h := newAuthHandler(t, Options{RootPath: "/monitoring"}, clock)

	rec := serve(h, apiRequest(http.MethodGet, "/monitoring/queues/default", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("GET a UI page without a cookie: status %d, want 200", rec.Code)
	}
	if body := rec.Body.String(); !strings.Contains(body, `window.FLAG_AUTH_ENABLED="true";`) {
		t.Errorf("index.html does not say auth is on:\n%s", body)
	}
}

// Setting only one of Username and Password is a mistake New refuses.
func TestNewPanicsOnHalfTheCredentials(t *testing.T) {
	for _, opts := range []Options{
		{Username: testUsername},
		{Password: testPassword},
	} {
		func() {
			defer func() {
				r := recover()
				if r == nil {
					t.Errorf("New(%+v) did not panic", opts)
					return
				}
				if msg, _ := r.(string); !strings.Contains(msg, "Username and Password") {
					t.Errorf("New(%+v) panicked with %v, want it to name Username and Password", opts, r)
				}
			}()
			opts.RedisConnOpt = asynq.RedisClientOpt{Addr: "127.0.0.1:0"}
			New(opts).Close()
		}()
	}
}

// Logout clears the cookie in the browser. It cannot revoke the Session:
// a copy of the cookie keeps working until it expires.
func TestLogoutClearsCookie(t *testing.T) {
	clock := &testClock{t: time.Date(2026, 12, 9, 10, 0, 0, 0, time.UTC)}
	h := newAuthHandler(t, Options{RootPath: "/monitoring"}, clock)
	login(t, h, "/monitoring")

	rec := serve(h, apiRequest(http.MethodPost, "/monitoring/api/logout", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("logout: status %d, want 200", rec.Code)
	}
	c := sessionCookie(rec)
	if c == nil {
		t.Fatal("logout did not touch the session cookie")
	}
	if c.Value != "" || c.MaxAge >= 0 || c.Path != "/monitoring" {
		t.Errorf("logout cookie = %+v, want an empty value, Max-Age<0 and Path /monitoring", c)
	}
}

// The cookie logout clears is Secure under the same rules as the one login
// sets: always with SecureCookie, otherwise only when the request says HTTPS.
func TestLogoutCookieSecure(t *testing.T) {
	clock := &testClock{t: time.Date(2026, 12, 9, 10, 0, 0, 0, time.UTC)}

	for _, tc := range []struct {
		desc         string
		secureCookie bool
		tls          bool
		proto        string
		wantSecure   bool
	}{
		{desc: "plain HTTP"},
		{desc: "TLS", tls: true, wantSecure: true},
		{desc: "behind an HTTPS proxy", proto: "https", wantSecure: true},
		{desc: "behind an HTTP proxy", proto: "http"},
		{desc: "SecureCookie over plain HTTP", secureCookie: true, wantSecure: true},
		{desc: "SecureCookie behind an HTTP proxy", secureCookie: true, proto: "http", wantSecure: true},
		{desc: "SecureCookie behind an HTTPS proxy", secureCookie: true, proto: "https", wantSecure: true},
		{desc: "SecureCookie with TLS", secureCookie: true, tls: true, wantSecure: true},
	} {
		t.Run(tc.desc, func(t *testing.T) {
			h := newAuthHandler(t, Options{RootPath: "/monitoring", SecureCookie: tc.secureCookie}, clock)
			r := apiRequest(http.MethodPost, "/monitoring/api/logout", nil)
			if tc.tls {
				r.TLS = &tls.ConnectionState{}
			}
			if tc.proto != "" {
				r.Header.Set("X-Forwarded-Proto", tc.proto)
			}
			rec := serve(h, r)
			if rec.Code != http.StatusOK {
				t.Fatalf("logout: status %d, want 200", rec.Code)
			}
			c := sessionCookie(rec)
			if c == nil {
				t.Fatal("logout did not touch the session cookie")
			}
			if c.Secure != tc.wantSecure {
				t.Errorf("Secure = %v, want %v", c.Secure, tc.wantSecure)
			}
		})
	}
}
