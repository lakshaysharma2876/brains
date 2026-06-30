import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 60_000,
  expect: {
    timeout: 10_000
  },
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3100",
    url: "http://127.0.0.1:3100",
    reuseExistingServer: true,
    timeout: 120_000,
    env: {
      ...process.env,
      BRAIN_INDEX_PATH: "data/private/__missing-e2e-brain-index.json",
      BRAIN_INDEX_URL: "",
      OPENAI_BRAIN_INDEX_FILE_ID: "",
      OPENAI_VECTOR_STORE_ID: "",
      OPENAI_API_KEY: "",
      ENABLE_MISTY_OWNER_PORTAL: "1"
    }
  },
  use: {
    baseURL: "http://127.0.0.1:3100",
    trace: "on-first-retry",
    screenshot: "only-on-failure"
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 920 } }
    },
    {
      name: "mobile",
      use: { ...devices["iPhone 15"] }
    }
  ]
});
