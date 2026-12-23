import { defineConfig, devices } from "@playwright/test";
import { e2eDatabaseUrl } from "./e2e/env";

// Ayrı E2E veritabanı tanımlıysa sunucu ayrı portta, o veritabanıyla başlatılır (geliştirme
// sunucusu ve verisi etkilenmez).
const separateDb = !!process.env.DATABASE_URL_E2E;
const port = Number(process.env.PORT ?? (separateDb && !process.env.CI ? 3100 : 3000));
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${port}`;

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "off",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        // CI'da üretim derlemesi, lokalde dev sunucusu.
        command: process.env.CI ? `pnpm start --port ${port}` : `pnpm dev --port ${port}`,
        url: `${baseURL}/api/health`,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
        env: separateDb
          ? { DATABASE_URL: e2eDatabaseUrl ?? "", BETTER_AUTH_URL: baseURL }
          : undefined,
      },
});
