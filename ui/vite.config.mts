/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The Go server (static.go) renders only index.html, as an html/template with
// "/[[" "]]" delimiters. The build therefore uses the placeholder base
// "/[[.RootPath]]/" for the URLs in index.html, and every URL inside the JS or
// CSS bundle is made relative to that file, so it never carries the
// placeholder. See docs/adr/0001-rewrite-ui-diverge-from-upstream.md.
export default defineConfig(({ command }) => ({
  // In dev, index.html is served by Vite at "/" and the root path flag stays
  // unrendered; parseFlags.ts falls back to "".
  base: command === "build" ? "/[[.RootPath]]/" : "/",
  plugins: [react()],
  build: {
    outDir: "build",
    // The single chunk is about 1.2 MB, on purpose.
    chunkSizeWarningLimit: 2048,
    rolldownOptions: {
      output: {
        // One JS file: a lazy chunk would be fetched from a URL that the
        // server does not template.
        codeSplitting: false,
      },
    },
  },
  experimental: {
    renderBuiltUrl(_filename, { hostType }) {
      return hostType === "html" ? undefined : { relative: true };
    },
  },
  test: {
    // Unit tests for hooks, providers and views (#5, step 1b). They run in
    // jsdom and never touch the Go server: mock api.ts instead.
    environment: "jsdom",
    setupFiles: ["./src/setupTests.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
  },
  server: {
    port: 3000,
    proxy: {
      // The Go server (`go run ./cmd/asynqmon`) with an empty root path.
      "/api": process.env.ASYNQMON_API_URL ?? "http://localhost:8080",
    },
  },
}));
