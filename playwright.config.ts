import { defineConfig } from "@playwright/test";
import { testDbUrl } from "./e2e/guard";

const PORT = 3101;
const dbUrl = testDbUrl(); // throws if the test DB is missing or is production

export default defineConfig({
  testDir: "e2e",
  workers: 1,
  fullyParallel: false,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  globalSetup: "./e2e/global-setup.ts",
  use: { baseURL: `http://127.0.0.1:${PORT}`, channel: "chrome", headless: true, viewport: { width: 1280, height: 900 } },
  webServer: {
    command: `npx next build && npx next start -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}/upload`, // static page: ready before the DB is migrated
    timeout: 300_000,
    reuseExistingServer: false,
    env: {
      NEXT_DIST_DIR: ".next-e2e",
      DATABASE_URL: dbUrl,
      GEMINI_API_KEY: "e2e",
      GEMINI_MODEL: "mock",
      GEMINI_API_BASE: "http://127.0.0.1:3102",
      CRON_SECRET: "e2e-secret",
      ZOHO_CLIENT_ID: "", ZOHO_CLIENT_SECRET: "", ZOHO_REFRESH_TOKEN: "", ZOHO_ORG_ID: "", ZOHO_GRANT_CODE: "",
    },
  },
});
