import { expect, test, type Locator, type Page } from "@playwright/test";
import { signInWithCode } from "./helpers";

// These tests change the seed group "Casa" and put it back as it was, so they
// run one after another.
test.describe.configure({ mode: "serial" });

const section = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const doneButton = (title: string) => ({ name: `Marcar «${title}» como hecha` });
const pendingButton = (title: string) => ({ name: `Marcar «${title}» como pendiente` });

/** Mouse drag (the touch version is a long press; same code path in dnd-kit). */
async function drag(page: Page, card: Locator, targetSection: string) {
  const from = (await card.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2 + 12, { steps: 4 });
  const to = (await section(page, targetSection).boundingBox())!;
  await page.mouse.move(to.x + to.width / 2, to.y + 16, { steps: 12 });
  await page.mouse.up();
}

test.beforeEach(async ({ page }) => {
  await page.goto("/tareas");
  await expect(section(page, "Casa")).toBeVisible();
});

test("overdue tasks come first, in red, out of their category", async ({ page }) => {
  await expect(page.getByRole("region").first()).toHaveAccessibleName("Vencidas");
  const overdue = section(page, "Vencidas");
  await expect(overdue).toContainText("Arreglar la persiana");
  await expect(overdue).toContainText("Ayer 20:00");
  await expect(overdue).toContainText("Revisar");
  await expect(section(page, "Casa")).not.toContainText("Arreglar la persiana");
});

test("marking a task done folds it into «hechas» and it stays after reload", async ({ page }) => {
  const compra = section(page, "Compra");
  await compra.getByRole("button", doneButton("Comprar pan y fruta")).click();
  await expect(compra.getByRole("button", { name: "2 hechas" })).toBeVisible();
  await expect(compra).not.toContainText("Comprar pan y fruta");

  await page.reload();
  await compra.getByRole("button", { name: "2 hechas" }).click();
  await compra.getByRole("button", pendingButton("Comprar pan y fruta")).click();
  await expect(compra.getByRole("button", { name: "1 hecha" })).toBeVisible();
  await expect(compra.getByRole("button", doneButton("Comprar pan y fruta"))).toBeVisible();
});

test("Mías shows only my tasks", async ({ page }) => {
  await page.getByRole("button", { name: "Mías", exact: true }).click();
  await expect(page.getByText("Llamar al fontanero")).toBeVisible();
  await expect(page.getByText("Bajar la basura y el reciclaje")).toHaveCount(0);
  await expect(section(page, "Vencidas")).toHaveCount(0);
  await page.getByRole("button", { name: "Todos", exact: true }).click();
  await expect(page.getByText("Bajar la basura y el reciclaje")).toBeVisible();
});

test("filters show as chips that can be removed", async ({ page }) => {
  await page.getByRole("button", { name: "Filtros", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Filtros" });
  await sheet.getByRole("button", { name: "Marcos" }).click();
  await sheet.getByRole("button", { name: "Casa" }).click();
  await sheet.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect(sheet).toBeHidden();

  await expect(page.getByRole("button", { name: "Filtros, 2 activos" })).toBeVisible();
  await expect(page.getByRole("region")).toHaveCount(2); // Vencidas + Casa
  await expect(section(page, "Casa")).toContainText("Bajar la basura y el reciclaje");
  await expect(page.getByText("Llamar al fontanero")).toHaveCount(0);

  await page.getByRole("button", { name: "Quitar filtro Casa" }).click();
  await expect(page.getByRole("button", { name: "Filtros, 1 activo" })).toBeVisible();
  await page.getByRole("button", { name: "Limpiar", exact: true }).click();
  await expect(page.getByRole("button", { name: "Filtros", exact: true })).toBeVisible();
  await expect(page.getByText("Llamar al fontanero")).toBeVisible();
});

test("categories can be created and deleted from Grupo", async ({ page }) => {
  await page.goto("/grupo?vista=categorias");
  await page.getByRole("button", { name: "Nueva categoría" }).click();
  const sheet = page.getByRole("dialog", { name: "Categorías" });
  await sheet.getByPlaceholder("Ej. Mascotas").fill("Mascotas e2e");
  await sheet.getByRole("radio", { name: "Color rosa" }).click();
  await sheet.getByRole("button", { name: "Añadir" }).click();
  await sheet.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(sheet).toBeHidden();

  const list = page.getByRole("list", { name: "Categorías" });
  await expect(list).toContainText("Mascotas e2e");
  await expect(list.getByRole("progressbar", { name: "Mascotas e2e: 0 de 0 hechas" })).toBeVisible();

  await list.getByRole("button", { name: "Editar categoría Mascotas e2e" }).click();
  await sheet.getByRole("button", { name: "Borrar categoría Mascotas e2e" }).click();
  await sheet.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(sheet).toBeHidden();
  await expect(list).not.toContainText("Mascotas e2e");
});

test("dragging a task to another category moves it", async ({ page }) => {
  await drag(page, section(page, "Compra").getByText("Comprar pan y fruta"), "Casa");
  await expect(section(page, "Casa")).toContainText("Comprar pan y fruta");

  await page.reload();
  await expect(section(page, "Casa")).toContainText("Comprar pan y fruta");

  await drag(page, section(page, "Casa").getByText("Comprar pan y fruta"), "Compra");
  await expect(section(page, "Compra")).toContainText("Comprar pan y fruta");
  await expect(section(page, "Casa")).not.toContainText("Comprar pan y fruta");
});

test("changes made by someone else appear without reloading", async ({ page, browser }) => {
  test.slow(); // A second sign-in.
  const title = "Bajar la basura y el reciclaje";
  const casa = section(page, "Casa");
  await expect(casa.getByRole("button", doneButton(title))).toBeVisible();

  const marcos = await (await browser.newContext({ storageState: { cookies: [], origins: [] } })).newPage();
  await signInWithCode(marcos, "marcos@wedo.test");
  const marcosCasa = section(marcos, "Casa");
  await marcosCasa.getByRole("button", doneButton(title)).click();
  await expect(marcosCasa.getByRole("button", { name: "1 hecha" })).toBeVisible();

  // Patricia's screen updates by itself.
  await expect(casa.getByRole("button", { name: "1 hecha" })).toBeVisible({ timeout: 10_000 });
  await expect(casa.getByRole("button", doneButton(title))).toHaveCount(0);

  await marcosCasa.getByRole("button", { name: "1 hecha" }).click();
  await marcosCasa.getByRole("button", pendingButton(title)).click();
  await expect(casa.getByRole("button", doneButton(title))).toBeVisible({ timeout: 10_000 });
});
