import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./test";
import { CASA } from "./helpers";

/** WCAG 2.1 A/AA with axe; fails listing each rule and where. */
async function expectNoAxeViolations(page: Page, where: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const report = violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 4).join(" | ")}`);
  expect(report, `axe on ${where}`).toEqual([]);
}

/**
 * Every visible control is at least 44×44 and has an accessible name.
 * Text fields only need the height (their width follows the layout).
 */
async function expectTouchTargets(page: Page, where: string) {
  const problems = await page.evaluate(() => {
    const out: string[] = [];
    const nodes = document.querySelectorAll<HTMLElement>(
      "a[href], button, input:not([type=hidden]), select, textarea, summary, [role=switch], [role=checkbox], [role=radio]",
    );
    for (const el of nodes) {
      // A stretched link covers its card: measure the card.
      const r = (el.dataset.stretched !== undefined ? el.parentElement! : el).getBoundingClientRect();
      const style = getComputedStyle(el);
      if (r.width === 0 || r.height === 0 || style.visibility === "hidden") continue;
      // Skip what's under a closed popover/dialog or off-screen hidden helpers.
      if (el.closest("[popover]:not(:popover-open), dialog:not([open]), .sr-only")) continue;
      const field = el.matches("input, select, textarea");
      const name = el.getAttribute("aria-label") || el.textContent?.trim() || (el as HTMLInputElement).labels?.[0]?.textContent?.trim() || el.getAttribute("placeholder") || "";
      if (r.height < 43.5 || (!field && r.width < 43.5)) out.push(`too small (${Math.round(r.width)}×${Math.round(r.height)}): ${el.tagName.toLowerCase()} «${name.slice(0, 40)}»`);
      if (!field && !name) out.push(`no name: ${el.outerHTML.slice(0, 80)}`);
    }
    return out;
  });
  expect(problems, `touch targets on ${where}`).toEqual([]);
}

async function check(page: Page, where: string) {
  await expectNoAxeViolations(page, where);
  await expectTouchTargets(page, where);
}

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("welcome, new group and join link", async ({ page }) => {
    await page.goto("/bienvenida");
    await expect(page.getByRole("link", { name: "Crear un grupo" })).toBeVisible();
    await page.getByText("Ya uso WeDo en otro dispositivo").click();
    await check(page, "bienvenida");
    await page.goto("/grupos/nuevo");
    await expect(page.getByLabel("Participante 1", { exact: true })).toBeVisible();
    await check(page, "nuevo grupo");
    await page.goto("/unirse/TEST-E2E2");
    await expect(page.getByRole("list", { name: "Participantes" })).toBeVisible();
    await check(page, "unirse");
  });
});

test("tabs, sheets and popovers", async ({ page }) => {
  test.slow();
  const nav = page.getByRole("navigation", { name: "Principal" });
  await page.goto(`${CASA}/tareas`);
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
  await expect(page.getByRole("region", { name: "Casa", exact: true })).toBeVisible();
  await check(page, "tareas");

  await page.getByRole("button", { name: "Filtros", exact: true }).click();
  await check(page, "filtros");
  await page.getByRole("dialog", { name: "Filtros" }).getByRole("button", { name: "Editar categorías" }).click();
  await check(page, "categorías");
  await page.keyboard.press("Escape");

  await page.getByRole("link", { name: "Abrir «Comprar pan y fruta»" }).click();
  await expect(page.getByRole("dialog", { name: "Comprar pan y fruta" })).toBeVisible();
  await check(page, "detalle");
  await page.getByRole("dialog").first().getByRole("button", { name: "Cerrar" }).click();
  await expect(page).toHaveURL(/\/tareas$/);

  await page.getByRole("button", { name: /^Añadir tarea/ }).click();
  await page.getByRole("dialog", { name: "Nueva tarea" }).getByLabel("Qué hay que hacer").fill("Lucía regar las plantas mañana a las 20h");
  await check(page, "nueva tarea");
  await page.getByRole("dialog", { name: "Nueva tarea" }).getByRole("button", { name: "Cerrar" }).click();

  await page.getByRole("banner").getByRole("button", { name: /^Avisos/ }).click();
  await check(page, "avisos");
  await page.getByRole("button", { name: "Cerrar avisos" }).click();
  await page.getByRole("banner").getByRole("button", { name: "Tu perfil y ajustes" }).click();
  await check(page, "perfil");
  await page.keyboard.press("Escape");

  await nav.getByRole("link", { name: "Timeline" }).click();
  await expect(page.getByRole("list", { name: "Tareas del día" })).toBeVisible();
  await check(page, "timeline día");
  await page.getByRole("button", { name: "Semana", exact: true }).click();
  await check(page, "timeline semana");

  await nav.getByRole("link", { name: "Resumen" }).click();
  await expect(page.getByRole("heading", { name: "Lo que falta" })).toBeVisible();
  await check(page, "resumen");

  await nav.getByRole("link", { name: "Grupo" }).click();
  await expect(page.getByRole("list", { name: "Premios" })).toBeVisible();
  await check(page, "grupo premios");
  await page.getByRole("button", { name: "Editar «Desayuno en la cama»" }).click();
  await expect(page.getByRole("dialog", { name: "Editar premio" })).toBeVisible();
  await check(page, "editar premio");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Canjear «Elijo la peli del viernes»" }).click();
  await expect(page.getByRole("dialog", { name: "Elijo la peli del viernes" })).toBeVisible();
  await check(page, "canjear");
  await page.getByRole("button", { name: "Ahora no" }).click();
  await page.goto(`${CASA}/grupo?vista=miembros`);
  await expect(page.getByRole("list", { name: "Miembros" })).toBeVisible();
  await check(page, "grupo miembros");
  await page.goto(`${CASA}/grupo?vista=categorias`);
  await expect(page.getByRole("list", { name: "Categorías" })).toBeVisible();
  await check(page, "grupo categorías");

  await page.goto("/ajustes");
  await expect(page.getByRole("switch", { name: /^Me asignan/ })).toBeVisible();
  await check(page, "ajustes");

  await page.goto("/cuenta");
  await expect(page.getByRole("button", { name: "Crear código" })).toBeVisible();
  await check(page, "cuenta");

  await page.goto("/ayuda");
  await expect(page.getByRole("region", { name: "Preguntas frecuentes" })).toBeVisible();
  await check(page, "ayuda");

  await page.goto("/grupos");
  await expect(page.getByRole("list", { name: "Tus grupos" })).toBeVisible();
  await check(page, "grupos");
});
