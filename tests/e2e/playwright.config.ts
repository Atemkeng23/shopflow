import { defineConfig, devices } from "@playwright/test";

/**
 * The whole stack must already be running (nginx, catalog-api, orders-api, PostgreSQL, Redis).
 * URLs and the admin key come from the environment, so the same tests run locally and in CI.
 */
export default defineConfig({
  testDir: "./specs",
  timeout: 30_000,
  expect: { timeout: 5_000 },
  fullyParallel: true,
  // Each worker is a full browser: more workers than cores makes every test slower.
  workers: process.env.CI ? 2 : 3,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://127.0.0.1:8088",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
