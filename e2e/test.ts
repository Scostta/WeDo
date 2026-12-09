import { test as base, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { shiftClock } from "./clock.cjs";

export { expect } from "@playwright/test";
export type { APIRequestContext, Locator, Page } from "@playwright/test";

/** Offset of the e2e clock (set once in playwright.config.ts, the same for every process). */
const OFFSET = Number(process.env.E2E_CLOCK_OFFSET_MS || 0);

/** «Now» for the tests themselves: the same virtual time the app and the seed see. */
export const e2eNow = () => new Date(Date.now() + OFFSET);

/**
 * After a full load, wait until the loading screen (WedoLoader) is gone: it
 * covers the page for ~600 ms, and raw mouse moves (dragging, long press)
 * would land on it. Clicks wait by themselves; this keeps the rest simple.
 * Not with `waitUntil` other than «load» (a test that looks at the loader).
 */
function waitForLoaderAfterLoads(page: Page) {
  const loaderGone = () => page.locator("#wd-loader").waitFor({ state: "hidden", timeout: 5000 }).catch(() => {});
  const goto = page.goto.bind(page);
  page.goto = async (url, options) => {
    const response = await goto(url, options);
    if (!options?.waitUntil || options.waitUntil === "load") await loaderGone();
    return response;
  };
  const reload = page.reload.bind(page);
  page.reload = async (options) => {
    const response = await reload(options);
    if (!options?.waitUntil || options.waitUntil === "load") await loaderGone();
    return response;
  };
}

/** Pages get the virtual clock before any of the app's code runs. */
async function withClock(context: BrowserContext) {
  if (OFFSET) await context.addInitScript(shiftClock, OFFSET);
  context.on("page", waitForLoaderAfterLoads);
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
