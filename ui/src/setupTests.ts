// Runs before every test file (vite.config.mts, test.setupFiles).
import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// Testing Library unmounts after each test by itself only when the test API is
// global; this config imports describe/it/expect from "vitest" instead.
afterEach(() => {
  cleanup();
});
