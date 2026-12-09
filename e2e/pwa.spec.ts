import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./test";
import { CASA } from "./helpers";

test("manifest and icons for installing the app", async ({ request }) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({ name: "WeDo", display: "standalone", theme_color: "#7435DC", start_url: "/" });
  expect(manifest.icons.map((i: { purpose: string }) => i.purpose)).toEqual(["any", "any", "maskable"]);
  for (const path of [...manifest.icons.map((i: { src: string }) => i.src), "/apple-touch-icon.png", "/favicon.svg"]) {
    expect((await request.get(path)).status(), path).toBe(200);
  }
});

test.describe("a brand-new group", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("shows the welcome steps and sets up suggested categories", async ({ page }) => {
    await page.goto("/grupos/nuevo");
    await page.getByLabel("Nombre del grupo").fill("Piso nuevo");
    await page.getByLabel("Tu nombre", { exact: true }).fill("Eva");
    await page.getByRole("button", { name: "Crear grupo" }).click();
    await page.getByRole("link", { name: "Ir al grupo" }).click();

    const welcome = page.getByRole("region", { name: "Te damos la bienvenida a Piso nuevo" });
    await expect(welcome).toBeVisible();
    await expect(welcome.getByRole("button", { name: "Compartir invitación" })).toBeVisible();
    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(axe.violations.map((v) => v.id)).toEqual([]);

    await welcome.getByRole("button", { name: "Usar las sugeridas" }).click();
    await expect(welcome).toContainText("Ordena las tareas por categorías (hecho)");
    // This new group's own Grupo › Categorías.
    await page.goto(new URL(page.url()).pathname.replace("/tareas", "/grupo?vista=categorias"));
    const list = page.getByRole("list", { name: "Categorías" });
    for (const name of ["Casa", "Compra", "Papeleo", "Planes"]) await expect(list).toContainText(name);
  });
});

test("offline: the last seen tasks stay readable", async ({ page, context }) => {
  await page.goto(`${CASA}/tareas`);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // Load it once through the service worker so it keeps a copy.
  await page.reload();
  await expect(page.getByRole("link", { name: "Abrir «Comprar pan y fruta»" })).toBeVisible();
  await expect.poll(() => page.evaluate(async (path) => Boolean(await caches.match(path)), `${CASA}/tareas`)).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("status").filter({ hasText: "Sin conexión" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Abrir «Comprar pan y fruta»" })).toBeVisible();

  // A screen never opened on this device: the offline page, at its own address,
  // and it stays there (it used to turn into «Algo ha fallado» once the app started).
  await page.evaluate(async () => caches.delete("wedo-pages-v3").then(() => undefined));
  await page.goto(`${CASA}/resumen`).catch(() => undefined);
  await expect(page).toHaveURL(/\/offline\.html\?desde=/);
  await expect(page.getByRole("heading", { name: "Sin conexión" })).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(page.getByRole("heading", { name: "Sin conexión" })).toBeVisible();

  // The connection comes back: to the screen that couldn't open.
  await context.setOffline(false);
  await expect(page).toHaveURL(new RegExp(`${CASA}/resumen$`), { timeout: 10_000 });
  await expect(page.getByRole("heading", { level: 1, name: "Resumen" })).toBeVisible();
});
