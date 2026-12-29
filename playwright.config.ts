import { defineConfig } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { realpathSync } from "node:fs";
import { join } from "node:path";

const password = process.env.WATCHTOWER_E2E_PASSWORD ??= randomUUID();
const root = process.env.WATCHTOWER_E2E_ROOT ??= join(realpathSync(tmpdir()), "tower-e2e-" + randomUUID());
const baseURL = "http://127.0.0.1:43171";
export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/e2e/setup.ts",
  timeout: 90_000,
  workers: 1,
  use: {
    baseURL,
    httpCredentials: { username: "watchtower", password, send: "always", origin: baseURL },
    acceptDownloads: true,
  },
  webServer: {
    command: "npm run dev -- -p 43171",
    url: baseURL + "/api/health",
    env: { WATCHTOWER_PASSWORD: password, WATCHTOWER_PROJECT_ROOTS: root, FOUNDRY_IQ_MODE: "mock", NEXT_PUBLIC_IQ_MODE: "mock" },
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
