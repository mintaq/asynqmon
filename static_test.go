package asynqmon

import (
	"io/fs"
	"mime"
	"net/http"
	"net/http/httptest"
	"path"
	"regexp"
	"strconv"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/hibiken/asynq"
)

// fakeIndexHTML mirrors the shape of the built index.html: asset URLs and
// runtime flags carry the "/[[ ... ]]" placeholders that static.go renders.
const fakeIndexHTML = `<!DOCTYPE html>
<html>
  <head>
    <link rel="stylesheet" href="/[[.RootPath]]/assets/index.css">
    <script>
      window.FLAG_ROOT_PATH="/[[.RootPath]]";
      window.FLAG_PROMETHEUS_SERVER_ADDRESS="/[[.PrometheusAddr]]";
      window.FLAG_READ_ONLY="/[[.ReadOnly]]";
      window.FLAG_AUTH_ENABLED="/[[.AuthEnabled]]";
    </script>
  </head>
  <body><script type="module" src="/[[.RootPath]]/assets/index.js"></script></body>
</html>
`

// newTestUI returns a handler serving ui from rootPath, without touching Redis.
func newTestUI(t *testing.T, rootPath string, ui fs.FS) http.Handler {
	t.Helper()
	h := newHTTPHandler(Options{
		RootPath:          rootPath,
		RedisConnOpt:      asynq.RedisClientOpt{Addr: "127.0.0.1:0"},
		PrometheusAddress: "http://prometheus:9090",
		ReadOnly:          true,
	}, handlerEnv{ui: ui})
	t.Cleanup(func() { h.Close() })
	return h
}

func get(t *testing.T, h http.Handler, path string) *httptest.ResponseRecorder {
	t.Helper()
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
	return rec
}

// Every UI path that is not a file in the bundle, including SPA deep links,
// gets the rendered index.html, and so does index.html itself.
func TestUIIndexRendersUnderRootPath(t *testing.T) {
	ui := fstest.MapFS{"index.html": {Data: []byte(fakeIndexHTML)}}

	tests := []struct {
		rootPath string
		paths    []string
		want     []string
	}{
		{
			rootPath: "",
			paths:    []string{"/", "/queues/default/pending", "/index.html"},
			want: []string{
				`href="/assets/index.css"`,
				`src="/assets/index.js"`,
				`window.FLAG_ROOT_PATH="";`,
				`window.FLAG_PROMETHEUS_SERVER_ADDRESS="http:\/\/prometheus:9090";`,
				`window.FLAG_READ_ONLY="true";`,
				`window.FLAG_AUTH_ENABLED="false";`,
			},
		},
		{
			rootPath: "/monitoring",
			paths:    []string{"/monitoring", "/monitoring/", "/monitoring/queues/default/pending", "/monitoring/index.html"},
			want: []string{
				`href="/monitoring/assets/index.css"`,
				`src="/monitoring/assets/index.js"`,
				`window.FLAG_ROOT_PATH="\/monitoring";`,
				`window.FLAG_PROMETHEUS_SERVER_ADDRESS="http:\/\/prometheus:9090";`,
				`window.FLAG_READ_ONLY="true";`,
				`window.FLAG_AUTH_ENABLED="false";`,
			},
		},
	}

	for _, tc := range tests {
		h := newTestUI(t, tc.rootPath, ui)
		for _, path := range tc.paths {
			t.Run("GET "+path, func(t *testing.T) {
				rec := get(t, h, path)
				if rec.Code != http.StatusOK {
					t.Fatalf("status = %d, want 200; body: %s", rec.Code, rec.Body)
				}
				if got := rec.Header().Get("Content-Type"); got != "text/html; charset=utf-8" {
					t.Errorf("Content-Type = %q, want text/html; charset=utf-8", got)
				}
				body := rec.Body.String()
				for _, w := range tc.want {
					if !strings.Contains(body, w) {
						t.Errorf("body missing %s\nbody:\n%s", w, body)
					}
				}
			})
		}
	}
}

// Assets get their Content-Type from the file extension. Each fake file's bytes
// would sniff as something else, so only an extension lookup gets them right.
func TestUIAssetContentTypeByExtension(t *testing.T) {
	tests := []struct {
		file      string
		data      string
		mediaType string // the standard type, without parameters
	}{
		{"assets/index.css", "body { margin: 0 }", "text/css"},                            // sniffs as text/plain
		{"assets/index.js", "<!DOCTYPE html>", "text/javascript"},                         // RFC 9239; sniffs as text/html
		{"assets/inter.woff2", "not really a font", "font/woff2"},                         // RFC 8081; sniffs as text/plain
		{"assets/logo.svg", `<svg xmlns="http://www.w3.org/2000/svg"/>`, "image/svg+xml"}, // sniffs as text/xml or text/plain
		{"manifest.json", `{"name": "asynqmon"}`, "application/json"},                     // sniffs as text/plain
	}

	ui := fstest.MapFS{"index.html": {Data: []byte(fakeIndexHTML)}}
	for _, tc := range tests {
		ui[tc.file] = &fstest.MapFile{Data: []byte(tc.data)}
	}

	for _, rootPath := range []string{"", "/monitoring"} {
		h := newTestUI(t, rootPath, ui)
		for _, tc := range tests {
			path := rootPath + "/" + tc.file
			t.Run("GET "+path, func(t *testing.T) {
				rec := get(t, h, path)
				if rec.Code != http.StatusOK {
					t.Fatalf("status = %d, want 200", rec.Code)
				}
				ct := rec.Header().Get("Content-Type")
				if got, _, err := mime.ParseMediaType(ct); err != nil || got != tc.mediaType {
					t.Errorf("Content-Type = %q, want media type %s", ct, tc.mediaType)
				}
				if got := rec.Body.String(); got != tc.data {
					t.Errorf("body = %q, want the file's bytes %q", got, tc.data)
				}
			})
		}
	}
}

// The committed ui/build is what every consumer serves. Check its shape against
// what static.go can serve: only index.html is templated.
func TestEmbeddedUIBundle(t *testing.T) {
	// A lazy chunk would be fetched from a URL nobody templated.
	t.Run("one JS file", func(t *testing.T) {
		var scripts []string
		err := fs.WalkDir(uiBuild, ".", func(p string, d fs.DirEntry, err error) error {
			if err == nil && !d.IsDir() && path.Ext(p) == ".js" {
				scripts = append(scripts, p)
			}
			return err
		})
		if err != nil {
			t.Fatal(err)
		}
		if len(scripts) != 1 {
			t.Errorf("bundle has %d .js files %v, want exactly 1", len(scripts), scripts)
		}
	})

	// URLs written into the JS or CSS bundle are never rendered, so they must
	// not carry the root path placeholder, raw or URL-encoded.
	t.Run("no root path placeholder outside index.html", func(t *testing.T) {
		err := fs.WalkDir(uiBuild, ".", func(p string, d fs.DirEntry, err error) error {
			if err != nil || d.IsDir() || p == "index.html" {
				return err
			}
			switch path.Ext(p) {
			case ".js", ".css", ".json", ".svg":
			default:
				return nil
			}
			data, err := fs.ReadFile(uiBuild, p)
			if err != nil {
				return err
			}
			for _, ph := range []string{"[[.RootPath]]", "%5B%5B.RootPath%5D%5D"} {
				if strings.Contains(string(data), ph) {
					t.Errorf("%s contains %q, which static.go never renders", p, ph)
				}
			}
			return nil
		})
		if err != nil {
			t.Fatal(err)
		}
	})

	// Every local URL in the rendered index.html points under the root path, at
	// a file in the bundle that is served as itself, not as the SPA fallback.
	for _, rootPath := range []string{"", "/monitoring"} {
		t.Run("index.html URLs resolve under root path "+strconv.Quote(rootPath), func(t *testing.T) {
			h := newTestUI(t, rootPath, uiBuild)
			index := get(t, h, rootPath+"/queues/default/pending").Body.String()

			urls := regexp.MustCompile(`(?:src|href)="(/[^"]*)"`).FindAllStringSubmatch(index, -1)
			if len(urls) == 0 {
				t.Fatalf("no local src or href URLs in index.html:\n%s", index)
			}
			scripts := 0
			for _, m := range urls {
				u := m[1]
				if !strings.HasPrefix(u, rootPath+"/") || strings.HasPrefix(u, "//") {
					t.Errorf("URL %q is not under root path %q", u, rootPath)
					continue
				}
				name := strings.TrimPrefix(u, rootPath+"/")
				if _, err := fs.Stat(uiBuild, name); err != nil {
					t.Errorf("URL %q: %s is not in the bundle", u, name)
					continue
				}
				if path.Ext(name) == ".js" {
					scripts++
				}
				rec := get(t, h, u)
				if ct := rec.Header().Get("Content-Type"); rec.Code != http.StatusOK || strings.HasPrefix(ct, "text/html") {
					t.Errorf("GET %s: status %d, Content-Type %q", u, rec.Code, ct)
				}
			}
			if scripts != 1 {
				t.Errorf("index.html loads %d scripts, want 1", scripts)
			}
		})
	}
}
