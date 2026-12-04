import { defineConfig, devices } from "@playwright/test";

// The cron test calls /api/cron/tick with CRON_SECRET (values are never printed).
try {
  process.loadEnvFile(".env.local");
} catch {
  // No .env.local: `pnpm env:local` creates it.
}

// Production build on its own port: what ships, no dev overlay, no clash with `pnpm dev`.
// Requires local Supabase running (`pnpm supabase start`) and .env.local (`pnpm env:local`).
const PORT = 3100;

const mobile = {
  ...devices["Desktop Chrome"],
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
};

export default defineConfig({
  testDir: "e2e",
  // Recreates the e2e copy of the seed (users @e2e.test) before each run; see e2e/global-setup.ts.
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "on-first-retry",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/, use: mobile },
    {
      name: "mobile-chromium",
      dependencies: ["setup"],
      // Signed in as Patricia (seed admin of "Casa") unless a test opts out.
      use: { ...mobile, storageState: "playwright/.auth/patricia.json" },
    },
  ],
  webServer: {
    command: `pnpm build && pnpm start --port ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
  },
});
