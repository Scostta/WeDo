import { test as base, type Browser, type BrowserContext } from "@playwright/test";
import { shiftClock } from "./clock.cjs";

export { expect } from "@playwright/test";
export type { APIRequestContext, Locator, Page } from "@playwright/test";

/** Offset of the e2e clock (set once in playwright.config.ts, the same for every process). */
const OFFSET = Number(process.env.E2E_CLOCK_OFFSET_MS || 0);

/** «Now» for the tests themselves: the same virtual time the app and the seed see. */
export const e2eNow = () => new Date(Date.now() + OFFSET);

/** Pages get the virtual clock before any of the app's code runs. */
async function withClock(context: BrowserContext) {
  if (OFFSET) await context.addInitScript(shiftClock, OFFSET);
  return context;
}

/** A second person on the same browser (own cookies), with the virtual clock too. */
export async function newSignedOutPage(browser: Browser) {
  const context = await withClock(await browser.newContext({ storageState: { cookies: [], origins: [] } }));
  return context.newPage();
}

/** Use this `test` (not @playwright/test's) in every spec: it brings the virtual clock. */
export const test = base.extend({
  // Playwright's fixture callback, not React's `use`.
  context: async ({ context }, provide) => {
    await provide(await withClock(context));
  },
});
