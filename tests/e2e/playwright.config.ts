import { defineConfig } from "@playwright/test";

/**
 * Corremos contra el docker compose ya levantado (http://localhost:8000).
 * `workers: 1` para que los asserts contra DB/disco no choquen entre specs.
 * Cada spec crea su propio user con email único, así aislamos data por test.
 */
export default defineConfig({
  testDir: "./specs",
  timeout: 90_000, // algunos flows hacen generación LLM (~30s cada uno)
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:8000",
    extraHTTPHeaders: {
      "Content-Type": "application/json",
    },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
});
