import path from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

// The cron test calls /api/cron/tick with CRON_SECRET (values are never printed).
try {
  process.loadEnvFile(".env.local");
} catch {
  // No .env.local: `pnpm pb:setup` creates it.
}

// The e2e clock (e2e/clock.cjs): the run starts at 12:00 in Madrid today, whatever the real
// time, so «today 18:30» in the seed is never overdue. Set once here; workers inherit it.
if (!process.env.E2E_CLOCK_OFFSET_MS) {
  const now = new Date();
  const noon = fromZonedTime(`${formatInTimeZone(now, "Europe/Madrid", "yyyy-MM-dd")}T12:00:00`, "Europe/Madrid");
  process.env.E2E_CLOCK_OFFSET_MS = String(noon.getTime() - now.getTime());
}
const CLOCK = path.resolve("e2e/clock.cjs").replaceAll("\\", "/");

// Production build on its own port: what ships, no dev overlay, no clash with `pnpm dev`.
// Requires the local PocketBase running (`pnpm pb:start`) and .env.local (`pnpm pb:setup`).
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
    url: `http://localhost:${PORT}/bienvenida`,
    // Never reuse a server started by hand: it wouldn't have the e2e clock.
    reuseExistingServer: false,
    // People created during the tests get an address that global-setup deletes.
    env: { E2E_CLOCK_PRELOAD: "1", NODE_OPTIONS: `--require ${CLOCK}`, WEDO_GUEST_DOMAIN: "invitado.e2e.test" },
    timeout: 300_000,
  },
});
