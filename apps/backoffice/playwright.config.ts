import { randomBytes } from "node:crypto";

import { defineConfig, devices } from "@playwright/test";

import { API_PORT, API_URL, E2E_DATABASE_URL, WEB_PORT, WEB_URL } from "./e2e/stack";

/**
 * Browser tests (openspec/specs/browser-tests). Run with `pnpm test:ui`, which resets the test
 * database first (e2e/reset-db.ts). Serial on purpose: simulator modes are global to the API.
 */

// Fresh for every run, so the test API never reuses the developer's secrets (ADR-003 R3).
const authSecret = randomBytes(32).toString("hex");
const proxySecret = randomBytes(32).toString("hex");

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]],
  use: {
    baseURL: WEB_URL,
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "sign-in", testMatch: /auth\.setup\.ts/ },
    {
      name: "journeys",
      testMatch: /.*\.spec\.ts/,
      dependencies: ["sign-in"],
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: [
    {
      name: "api",
      command: "node dist/main.js",
      cwd: "../api",
      url: `${API_URL}/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      stdout: "ignore",
      stderr: "pipe",
      env: {
        PORT: String(API_PORT),
        DATABASE_URL: E2E_DATABASE_URL,
        WEB_ORIGIN: WEB_URL,
        AUTH_SECRET: authSecret,
        INTERNAL_PROXY_SECRET: proxySecret,
        DEFAULT_USER_PASSWORD: "12345678",
        LOGIN_RATE_LIMIT: "1000",
        LOGIN_ACCOUNT_RATE_LIMIT: "1000",
        SWAGGER_ENABLED: "false",
        SIMULATED_CORE_MODE: "ok",
        SIMULATED_BUREAU_MODE: "ok",
        SIMULATED_KYC_MODE: "ok",
        SIMULATED_ESIGN_MODE: "ok",
        SIMULATED_CORE_BOOKING_MODE: "ok",
        // Short deadlines keep the timeout scenarios quick.
        DECISION_SERVICE_TIMEOUT_MS: "1500",
        CORE_TIMEOUT_MS: "1500",
        ESIGN_TIMEOUT_MS: "1500",
      },
    },
    {
      name: "backoffice",
      // A production build in its own folder: never a second dev server, never the dev .next.
      command: `pnpm exec next build && pnpm exec next start -p ${WEB_PORT}`,
      url: `${WEB_URL}/login`,
      reuseExistingServer: false,
      timeout: 300_000,
      stdout: "ignore",
      stderr: "pipe",
      env: {
        NEXT_DIST_DIR: ".next-e2e",
        API_URL,
        INTERNAL_PROXY_SECRET: proxySecret,
        DEMO_LOGIN: "on",
        DEMO_LOGIN_PASSWORD: "12345678",
        TRUST_X_REAL_IP: "false",
      },
    },
  ],
});
