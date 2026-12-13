import { defineConfig } from "@playwright/test";

const published = process.env.HOSTED_URL;

export default defineConfig({
  testDir: "./e2e",
  testMatch: "hosted.spec.ts",
  outputDir: "../test-results",
  workers: 1,
  reporter: "list",
  timeout: 90_000,
  use: { baseURL: published ?? "http://127.0.0.1:8798/NetSentinel/", channel: "chrome", viewport: { width: 1366, height: 768 } },
  webServer: published ? undefined : { command: "node e2e/serve-hosted.mjs 8798", url: "http://127.0.0.1:8798/NetSentinel/", reuseExistingServer: false },
});
