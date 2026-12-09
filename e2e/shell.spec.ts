import { expect, test, type Page } from "./test";
import { CASA } from "./helpers";

const TABS = [
  { label: "Tareas", path: "/tareas" },
  { label: "Timeline", path: "/timeline" },
  { label: "Resumen", path: "/resumen" },
  { label: "Grupo", path: "/grupo" },
];

test("/ redirects to /tareas", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/tareas$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tareas");
});

test("old addresses (an app installed before groups had URLs) open the same tab of the last group", async ({ page }) => {
  await page.goto(`${CASA}/tareas`);
  for (const tab of TABS) {
    await page.goto(tab.path);
    await expect(page).toHaveURL(new RegExp(`${CASA}${tab.path}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(tab.label);
  }
  await page.goto("/tareas?tarea=e2ext0000000004");
  await expect(page).toHaveURL(new RegExp(`${CASA}/tareas\\?tarea=e2ext0000000004$`));
  await expect(page.getByRole("dialog", { name: "Comprar pan y fruta" })).toBeVisible();
});

test("back from a group always goes to the list of groups", async ({ page }) => {
  // Opened straight into a group (as from the app icon or a notification).
  await page.goto(`${CASA}/timeline`);
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
  const nav = page.getByRole("navigation", { name: "Principal" });
  await nav.getByRole("link", { name: "Resumen" }).click();
  await expect(page).toHaveURL(/\/resumen$/);
  await nav.getByRole("link", { name: "Grupo" }).click();
  await expect(page).toHaveURL(/\/grupo$/);
  // The tabs don't pile up: one step back is the list.
  await page.goBack();
  await expect(page).toHaveURL(/\/grupos$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tus grupos");

  // In from the list, the arrow in the header goes back to it too.
  await page.getByRole("list", { name: "Tus grupos" }).getByRole("link", { name: /^Casa / }).click();
  await expect(page).toHaveURL(new RegExp(`${CASA}/tareas$`));
  await page.getByRole("banner").getByRole("link", { name: /^Volver a tus grupos/ }).click();
  await expect(page).toHaveURL(/\/grupos$/);
});

test("bottom bar has 5 slots and every tab navigates", async ({ page }) => {
  await page.goto(`${CASA}/tareas`);
  const nav = page.getByRole("navigation", { name: "Principal" });
  await expect(nav.getByRole("listitem")).toHaveCount(5);
  await expect(nav.getByRole("button", { name: "Añadir tarea" })).toBeVisible();

  for (const tab of TABS) {
    const link = nav.getByRole("link", { name: tab.label });
    await link.click();
    await expect(page).toHaveURL(new RegExp(`${tab.path}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(tab.label);
    await expect(link).toHaveAttribute("aria-current", "page");
  }
});

for (const tab of TABS) {
  test(`${tab.label}: common header, no horizontal scroll, touch targets >= 44px`, async ({ page }) => {
    await page.goto(`${CASA}${tab.path}`);

    const header = page.getByRole("banner");
    await expect(header.getByRole("link", { name: "Volver a tus grupos: Casa" })).toBeVisible();
    await expect(header.getByRole("button", { name: "Avisos" })).toBeVisible();
    await expect(header.getByRole("button", { name: "Tu perfil y ajustes" })).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);

    const targets = page.locator(
      "header button:visible, header a:visible, nav button:visible, nav a:visible",
    );
    const count = await targets.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      const box = await targets.nth(i).boundingBox();
      const name = await targets.nth(i).evaluate(
        (el) => el.getAttribute("aria-label") ?? el.textContent,
      );
      expect(box, `${name} has no box`).not.toBeNull();
      expect(box!.width, `${name} width`).toBeGreaterThanOrEqual(44);
      expect(box!.height, `${name} height`).toBeGreaterThanOrEqual(44);
    }
  });
}

test.describe("the loading screen", () => {
  const loader = (page: Page) => page.locator("#wd-loader");

  test("not in a browser tab", async ({ page, request }) => {
    // It's in the first HTML, but a browser tab never shows it.
    const html = await (await request.get(`${CASA}/tareas`)).text();
    expect(html).toContain('aria-label="Cargando WeDo"');
    await page.goto(`${CASA}/tareas`, { waitUntil: "domcontentloaded" });
    await expect(loader(page)).toBeHidden();
  });

  test("when opening the installed app: once, not on reload nor between tabs", async ({ page }) => {
    // As if opened from the home screen icon (display-mode: standalone).
    await page.context().addInitScript(() => {
      const real = window.matchMedia.bind(window);
      window.matchMedia = (query: string) =>
        query.includes("display-mode: standalone")
          ? ({ matches: true, media: query, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false } as MediaQueryList)
          : real(query);
    });

    await page.goto(`${CASA}/tareas`, { waitUntil: "commit" });
    await expect(page.getByRole("status", { name: "Cargando WeDo" })).toBeVisible();
    await expect(loader(page)).toBeHidden({ timeout: 5000 });
    await expect(page.getByRole("heading", { level: 1, name: "Tareas" })).toBeVisible();

    await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Timeline" }).click();
    await expect(page).toHaveURL(/\/timeline$/);
    await expect(loader(page)).toBeHidden();

    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(loader(page)).toBeHidden();
  });
});
