package asynqmon

import (
	"errors"
	"html/template"
	"io/fs"
	"mime"
	"net/http"
	"path"
	"path/filepath"
	"strings"
)

// uiAssetsHandler is a http.Handler that serves the built UI (the SPA) from
// contents. index.html is rendered as a template; every other file is served
// as is, and any path that is not a file falls back to index.html.
type uiAssetsHandler struct {
	rootPath       string
	contents       fs.FS // the built UI, rooted at its top directory
	indexFileName  string
	prometheusAddr string
	readOnly       bool
	authEnabled    bool
}

// ServeHTTP inspects the URL path to locate a file within the static dir
// on the SPA handler.
// If path '/' is requested, it will serve the index file, otherwise it will
// serve the file specified by the URL path.
func (h *uiAssetsHandler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	// Get the absolute path to prevent directory traversal.
	urlPath, err := filepath.Abs(r.URL.Path)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	// Get the path relative to the root path.
	if !strings.HasPrefix(urlPath, h.rootPath) {
		http.Error(w, "unexpected path prefix", http.StatusBadRequest)
		return
	}
	urlPath = strings.TrimPrefix(urlPath, h.rootPath)

	if code, err := h.serveFile(w, urlPath); err != nil {
		http.Error(w, err.Error(), code)
		return
	}
}

func (h *uiAssetsHandler) renderIndexFile(w http.ResponseWriter) error {
	// Note: Replace the default delimiter ("{{") with a custom one
	// since the bundler escapes the '{' character when it compiles index.html.
	// The leading slash is part of the delimiter, so "/[[.RootPath]]/x" renders
	// as "/x" under an empty RootPath. See docs/adr/0001-rewrite-ui-diverge-from-upstream.md.
	tmpl, err := template.New(h.indexFileName).Delims("/[[", "]]").ParseFS(h.contents, h.indexFileName)
	if err != nil {
		return err
	}
	data := struct {
		RootPath       string
		PrometheusAddr string
		ReadOnly       bool
		AuthEnabled    bool
	}{
		RootPath:       h.rootPath,
		PrometheusAddr: h.prometheusAddr,
		ReadOnly:       h.readOnly,
		AuthEnabled:    h.authEnabled,
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	return tmpl.Execute(w, data)
}

// serveFile writes file requested at path and returns http status code and error if any.
// If requested path is root, it serves the index file.
// Otherwise, it looks for file requiested in the static content filesystem
// and serves if a file is found.
// If a requested file is not found in the filesystem, it serves the index file to
// make sure when user refreshes the page in SPA things still work.
func (h *uiAssetsHandler) serveFile(w http.ResponseWriter, urlPath string) (code int, err error) {
	name := strings.TrimPrefix(urlPath, "/") // fs.FS paths are unrooted
	// index.html is a template: never serve it raw.
	if name == "" || name == h.indexFileName {
		if err := h.renderIndexFile(w); err != nil {
			return http.StatusInternalServerError, err
		}
		return http.StatusOK, nil
	}
	bytes, err := fs.ReadFile(h.contents, name)
	if err != nil {
		// If path is error (e.g. file not exist, path is a directory), serve index file.
		var pathErr *fs.PathError
		if errors.As(err, &pathErr) {
			if err := h.renderIndexFile(w); err != nil {
				return http.StatusInternalServerError, err
			}
			return http.StatusOK, nil
		}
		return http.StatusInternalServerError, err
	}
	w.Header().Set("Content-Type", contentType(name, bytes))

	if _, err := w.Write(bytes); err != nil {
		return http.StatusInternalServerError, err
	}
	return http.StatusOK, nil
}

// bundleContentTypes fixes the Content-Type of the file types the UI depends
// on to load: scripts, styles, fonts, icons and the manifest. Browsers reject a
// wrong type for these, so they must not depend on the host: Go's built-in mime
// table has no .woff2, and it is merged with the host's mime.types files, which
// slim images lack and distros fill differently.
var bundleContentTypes = map[string]string{
	".css":   "text/css; charset=utf-8",
	".js":    "text/javascript; charset=utf-8", // RFC 9239
	".json":  "application/json",
	".svg":   "image/svg+xml",
	".woff":  "font/woff",
	".woff2": "font/woff2",
}

// contentType returns the Content-Type for the bundle file at name, whose
// contents are data. The extension decides it: Vite emits separate CSS and the
// UI ships self-hosted .woff2 fonts, and sniffing data gets those wrong.
// See docs/adr/0001-rewrite-ui-diverge-from-upstream.md.
func contentType(name string, data []byte) string {
	ext := strings.ToLower(path.Ext(name))
	if ct, ok := bundleContentTypes[ext]; ok {
		return ct
	}
	// Anything else (images, source maps, licenses) renders fine either way,
	// so the host's table and then sniffing are good enough.
	if ct := mime.TypeByExtension(ext); ct != "" {
		return ct
	}
	return http.DetectContentType(data)
}
