import { defineConfig } from "@playwright/test";

// Dedicated ports so the E2E stack never collides with a developer's own
// `next dev` (3000) or Inngest dev server (8288).
const APP_PORT = 3100;
const APP_URL = `http://localhost:${APP_PORT}`;
const INNGEST_PORT = 8288;
const STUB_PORT = 4010;
const RUN_STORE_DIR = ".data/e2e-runs";

export default defineConfig({
  testDir: "./tests/e2e",
  outputDir: "test-results",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: APP_URL,
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
  },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
  webServer: [
    {
      // Local stand-in for the OpenAI Responses API.
      command: "node tests/e2e/mock-openai-server.mjs",
      url: `http://127.0.0.1:${STUB_PORT}/__health`,
      timeout: 30_000,
      reuseExistingServer: false,
      env: { MOCK_OPENAI_PORT: String(STUB_PORT) },
    },
    {
      // Fresh run store, then the app pointed at the stub through the real
      // OpenAI SDK path (AI_PROVIDER=openai).
      command: `node tests/e2e/reset-runs.mjs && npx next dev -p ${APP_PORT}`,
      url: APP_URL,
      timeout: 180_000,
      reuseExistingServer: false,
      env: {
        AI_PROVIDER: "openai",
        OPENAI_API_KEY: "test-key",
        OPENAI_BASE_URL: `http://127.0.0.1:${STUB_PORT}/v1`,
        OPENAI_MODEL: "mock-model",
        INNGEST_DEV: "1",
        RUN_STORE_DIR,
        NEXT_TELEMETRY_DISABLED: "1",
      },
    },
    {
      command: `npx inngest-cli dev -u ${APP_URL}/api/inngest --port ${INNGEST_PORT}`,
      url: `http://localhost:${INNGEST_PORT}`,
      timeout: 120_000,
      reuseExistingServer: false,
    },
  ],
});
