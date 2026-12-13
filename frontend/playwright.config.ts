import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";

const dataDir = process.env.NETSENTINEL_E2E_DATA ?? mkdtempSync(join(tmpdir(), "netsentinel-e2e-"));
process.env.NETSENTINEL_E2E_DATA = dataDir;

export default defineConfig({
  testDir: "./e2e",
  testIgnore: "hosted.spec.ts",
  outputDir: "../test-results",
  workers: 1,
  reporter: "list",
  use: { baseURL: "http://127.0.0.1:8799", channel: "chrome", viewport: { width: 1366, height: 768 } },
  webServer: {
    command: "uv run --project ../backend python -m netsentinel",
    url: "http://127.0.0.1:8799/",
    reuseExistingServer: false,
    env: { NETSENTINEL_DATA_DIR: dataDir, NETSENTINEL_PORT: "8799", NETSENTINEL_INTERFACES: "nsnone0" },
  },
});
