import { e2eNow, expect, newSignedOutPage, test, type Locator, type Page } from "./test";
import { signInAs, CASA } from "./helpers";

// These tests change the seed group "Casa" and put it back as it was, so they
// run one after another.
test.describe.configure({ mode: "serial" });

const section = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
/** A task in the list (by its link, so notification texts in the bell don't match). */
const taskLink = (page: Page, title: string) => page.getByRole("link", { name: `Abrir «${title}»`, exact: true });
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
  await page.goto(`${CASA}/tareas`);
  await expect(section(page, "Casa")).toBeVisible();
  // The list is visible before React hydrates it; drag & drop needs it hydrated.
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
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
  await expect(taskLink(page, "Llamar al fontanero")).toBeVisible();
  await expect(taskLink(page, "Bajar la basura y el reciclaje")).toHaveCount(0);
  await expect(section(page, "Vencidas")).toHaveCount(0);
  await page.getByRole("button", { name: "Todos", exact: true }).click();
  await expect(taskLink(page, "Bajar la basura y el reciclaje")).toBeVisible();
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
  await expect(taskLink(page, "Llamar al fontanero")).toHaveCount(0);

  await page.getByRole("button", { name: "Quitar filtro Casa" }).click();
  await expect(page.getByRole("button", { name: "Filtros, 1 activo" })).toBeVisible();
  await page.getByRole("button", { name: "Limpiar", exact: true }).click();
  await expect(page.getByRole("button", { name: "Filtros", exact: true })).toBeVisible();
  await expect(taskLink(page, "Llamar al fontanero")).toBeVisible();
});

test("categories can be created and deleted from Grupo", async ({ page }) => {
  await page.goto(`${CASA}/grupo?vista=categorias`);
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

test("quick add creates a category on the spot; its color is changed in Grupo", async ({ page }) => {
  const title = "Comprar pienso";
  await page.getByRole("button", { name: /^Añadir tarea/ }).click();
  const sheet = page.getByRole("dialog", { name: "Nueva tarea" });
  await sheet.getByLabel("Qué hay que hacer").fill(title);
  await sheet.getByRole("button", { name: /^Categoría: / }).click();
  const picker = page.getByRole("dialog", { name: "Categoría" });
  await picker.getByLabel("Nueva categoría").fill("Gato e2e");
  await picker.getByRole("button", { name: "Crear" }).click();
  await expect(picker).toBeHidden();
  await expect(sheet.getByRole("button", { name: "Categoría: Gato e2e. Cambiar" })).toBeVisible();
  await sheet.getByRole("button", { name: "Crear tarea" }).click();
  await expect(sheet).toBeHidden();
  await expect(section(page, "Gato e2e")).toContainText(title);

  // Pick another color from the editor's color sheet, then clean up.
  await page.goto(`${CASA}/grupo?vista=categorias`);
  const list = page.getByRole("list", { name: "Categorías" });
  await list.getByRole("button", { name: "Editar categoría Gato e2e" }).click();
  const editor = page.getByRole("dialog", { name: "Categorías" });
  await editor.getByRole("button", { name: /de Gato e2e, tocar para cambiar$/ }).click();
  await page.getByRole("dialog", { name: "Color de Gato e2e" }).getByRole("radio", { name: "Color cacao" }).click();
  await expect(editor.getByRole("button", { name: "Color cacao de Gato e2e, tocar para cambiar" })).toBeVisible();
  await editor.getByRole("button", { name: "Borrar categoría Gato e2e" }).click();
  await editor.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(editor).toBeHidden();
  await expect(list).not.toContainText("Gato e2e");

  await page.goto(`${CASA}/tareas`);
  await deleteTask(page, title);
});

test("dragging a task to another category moves it", async ({ page }) => {
  await drag(page, section(page, "Compra").getByText("Comprar pan y fruta"), "Casa");
  await expect(section(page, "Casa")).toContainText("Comprar pan y fruta");

  await page.reload();
  await expect(section(page, "Casa")).toContainText("Comprar pan y fruta");

  await drag(page, section(page, "Casa").getByText("Comprar pan y fruta"), "Compra");
  await expect(section(page, "Compra")).toContainText("Comprar pan y fruta");
  await expect(section(page, "Casa")).not.toContainText("Comprar pan y fruta");
  // The screen updates before the server does: check it was saved.
  await page.reload();
  await expect(section(page, "Compra")).toContainText("Comprar pan y fruta");
});

test("changes made by someone else appear without reloading", async ({ page, browser }) => {
  test.slow(); // A second sign-in.
  // Not a repeating task: completing one of those also creates the next one.
  const title = "Llamar al fontanero";
  const casa = section(page, "Casa");
  await expect(casa.getByRole("button", doneButton(title))).toBeVisible();

  const marcos = await newSignedOutPage(browser);
  await signInAs(marcos, "marcos@e2e.test");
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

// ---------------------------------------------------------------------------
// Task detail (phase 3)
// ---------------------------------------------------------------------------

const openTask = (page: Page, title: string) => page.getByRole("link", { name: `Abrir «${title}»` }).click();
const detail = (page: Page) => page.getByRole("dialog").first();

async function pick(page: Page, row: RegExp, sheetTitle: string, option: string) {
  await detail(page).getByRole("button", { name: row }).click();
  const sheet = page.getByRole("dialog", { name: sheetTitle });
  await sheet.getByRole("button", { name: option, exact: true }).click();
  await expect(sheet).toBeHidden();
}

test("a task opens in a detail sheet and closes back to the list", async ({ page }) => {
  await openTask(page, "Arreglar la persiana");
  const sheet = page.getByRole("dialog", { name: "Arreglar la persiana" });
  await expect(sheet).toBeVisible();
  await expect(page).toHaveURL(/\/tareas\?tarea=/);
  await expect(sheet).toContainText("Vencida · Ayer · 20:00");
  await expect(sheet.getByRole("button", { name: /^Asignada a/ })).toContainText("Marcos");
  await expect(sheet).toContainText("No hace falta, lo miro yo esta semana.");

  await sheet.getByRole("button", { name: "Cerrar" }).click();
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(/\/tareas$/);
});

test("the detail edits title, person, category and steps", async ({ page }) => {
  const title = "Llevar el coche al taller";
  await openTask(page, title);
  const sheet = detail(page);

  // Title (saved on Enter) shows up in the list behind.
  const titleField = sheet.getByLabel("Título de la tarea");
  await titleField.fill(`${title} (ITV)`);
  await titleField.press("Enter");
  await expect(section(page, "Coche")).toContainText(`${title} (ITV)`);

  await pick(page, /^Asignada a/, "Asignada a", "Lucía");
  await expect(sheet.getByRole("button", { name: /^Asignada a/ })).toContainText("Lucía");

  // «Mover a…» is the accessible alternative to dragging.
  await sheet.getByRole("button", { name: "Mover a…" }).click();
  await page.getByRole("dialog", { name: "Mover a…" }).getByRole("button", { name: "Planes", exact: true }).click();
  await expect(sheet.getByRole("button", { name: /^Categoría/ })).toContainText("Planes");
  await expect(section(page, "Planes")).toContainText(`${title} (ITV)`);

  await sheet.getByPlaceholder("Añadir paso").fill("Revisar el aceite");
  await sheet.getByPlaceholder("Añadir paso").press("Enter");
  await expect(sheet.getByRole("checkbox", { name: "Revisar el aceite" })).toHaveAttribute("aria-checked", "false");
  await expect(sheet).toContainText("0 de 1");
  await sheet.getByRole("checkbox", { name: "Revisar el aceite" }).click();
  await expect(sheet).toContainText("1 de 1");
  await expect(section(page, "Planes")).toContainText("1/1 pasos");
  await sheet.getByRole("button", { name: "Borrar paso Revisar el aceite" }).click();
  await expect(sheet).toContainText("Sin pasos todavía");

  // Put everything back.
  await titleField.fill(title);
  await titleField.press("Enter");
  await pick(page, /^Asignada a/, "Asignada a", "Andrés");
  await pick(page, /^Categoría/, "Mover a…", "Coche");
  await sheet.getByRole("button", { name: "Cerrar" }).click();
  await expect(section(page, "Coche")).toContainText(title);
  await expect(section(page, "Coche")).not.toContainText("(ITV)");
});

test("completing a repeating task creates the next one", async ({ page }) => {
  const title = "Pagar el IBI";
  const papeleo = section(page, "Papeleo");
  await openTask(page, title);
  await pick(page, /^Repetir/, "Repetir", "Cada semana");
  await detail(page).getByRole("button", { name: "Marcar como hecha" }).click();
  await expect(detail(page).getByRole("button", { name: "Hecha" })).toBeVisible();
  await detail(page).getByRole("button", { name: "Cerrar" }).click();

  // The done one is folded; next week's is pending.
  await expect(papeleo.getByRole("button", { name: "1 hecha" })).toBeVisible();
  await expect(papeleo.getByRole("link", { name: `Abrir «${title}»` })).toHaveCount(1);

  // Comment on the new one, then delete it.
  await openTask(page, title);
  const sheet = detail(page);
  await expect(sheet.getByRole("button", { name: /^Repetir/ })).toContainText("Cada semana");
  await sheet.getByPlaceholder("Escribe un comentario…").fill("Domiciliado desde ahora");
  await sheet.getByRole("button", { name: "Enviar comentario" }).click();
  await expect(sheet).toContainText("Domiciliado desde ahora");
  await expect(sheet).toContainText("Patricia");
  await sheet.getByRole("button", { name: "Borrar", exact: true }).click();
  await sheet.getByRole("button", { name: "Sí, borrar" }).click();
  await expect(sheet).toBeHidden();
  await expect(papeleo.getByRole("link", { name: `Abrir «${title}»` })).toHaveCount(0);

  // Put the original back: pending, not repeating.
  await papeleo.getByRole("button", { name: "1 hecha" }).click();
  await papeleo.getByRole("button", { name: `Marcar «${title}» como pendiente` }).click();
  await openTask(page, title);
  await pick(page, /^Repetir/, "Repetir", "No se repite");
  await detail(page).getByRole("button", { name: "Cerrar" }).click();
  await expect(papeleo.getByRole("link", { name: `Abrir «${title}»` })).toHaveCount(1);
});

// ---------------------------------------------------------------------------
// Quick add (phase 4)
// ---------------------------------------------------------------------------

/** A fake recognizer (Playwright has no microphone) that "hears" `phrase`. */
async function fakeSpeech(page: Page, phrase: string | null) {
  await page.addInitScript((heard) => {
    const w = window as unknown as Record<string, unknown>;
    if (heard === null) {
      w.SpeechRecognition = undefined;
      w.webkitSpeechRecognition = undefined;
      return;
    }
    class FakeRecognition {
      onresult: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      start() {
        setTimeout(() => this.onresult?.({ results: [Object.assign([{ transcript: heard }], { isFinal: true })] }), 200);
      }
      stop() {
        setTimeout(() => this.onend?.(), 50);
      }
      abort() {
        this.onend?.();
      }
    }
    w.SpeechRecognition = FakeRecognition;
    w.webkitSpeechRecognition = FakeRecognition;
  }, phrase);
  await page.reload();
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
}

async function deleteTask(page: Page, title: string) {
  await openTask(page, title);
  await detail(page).getByRole("button", { name: "Borrar", exact: true }).click();
  await detail(page).getByRole("button", { name: "Sí, borrar" }).click();
  await expect(page.getByRole("link", { name: `Abrir «${title}»` })).toHaveCount(0);
}

test("quick add: a typed phrase becomes editable chips and a task", async ({ page }) => {
  const title = "Regar las plantas del balcón";
  await page.getByRole("button", { name: /^Añadir tarea/ }).click();
  const sheet = page.getByRole("dialog", { name: "Nueva tarea" });
  const input = sheet.getByLabel("Qué hay que hacer");
  await input.fill("Lucía regar las plantas mañana a las 20h");

  await expect(sheet.getByRole("button", { name: "Persona: Lucía. Cambiar" })).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Cuándo: Mañana · 20:00. Cambiar" })).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Aviso: 30 min antes. Cambiar" })).toBeVisible();
  await expect(sheet).toContainText("Título: Regar las plantas");

  // Change a chip by hand; typing more doesn't undo it.
  await sheet.getByRole("button", { name: "Categoría: sin categoría. Cambiar" }).click();
  await page.getByRole("dialog", { name: "Categoría" }).getByRole("button", { name: "Casa", exact: true }).click();
  await input.fill("Lucía regar las plantas del balcón mañana a las 20h");
  await expect(sheet.getByRole("button", { name: "Categoría: Casa. Cambiar" })).toBeVisible();
  await expect(sheet).toContainText(`Título: ${title}`);

  await sheet.getByRole("button", { name: "Crear tarea" }).click();
  await expect(sheet).toBeHidden();
  await expect(section(page, "Casa")).toContainText(title);
  await expect(section(page, "Casa")).toContainText("Mañana 20:00");

  await deleteTask(page, title);
});

test("unassigned: created with «sin asignar», filtered, and whoever completes it takes it", async ({ page }) => {
  const title = "Regar el huerto";
  const start = await myPoints(page);
  await page.getByRole("button", { name: /^Añadir tarea/ }).click();
  const sheet = page.getByRole("dialog", { name: "Nueva tarea" });
  await sheet.getByLabel("Qué hay que hacer").fill("Regar el huerto sin asignar");
  await expect(sheet.getByRole("button", { name: "Persona: Sin asignar. Cambiar" })).toBeVisible();
  await sheet.getByRole("button", { name: "Crear tarea" }).click();
  await expect(sheet).toBeHidden();

  const none = section(page, "Sin categoría");
  const card = none.getByRole("listitem").filter({ has: taskLink(page, title) });
  await expect(card.getByRole("img", { name: "Sin asignar" })).toBeVisible();

  // Filtros › Persona › Sin asignar: only tasks nobody has.
  await page.getByRole("button", { name: "Filtros", exact: true }).click();
  const filters = page.getByRole("dialog", { name: "Filtros" });
  await filters.getByRole("button", { name: "Sin asignar" }).click();
  await filters.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect(taskLink(page, title)).toBeVisible();
  await expect(taskLink(page, "Llamar al fontanero")).toHaveCount(0);
  await page.getByRole("button", { name: "Quitar filtro Sin asignar" }).click();

  // Completing it makes it mine, with its point.
  await none.getByRole("button", doneButton(title)).click();
  await expect(pointsToast(page, "+1 para ti")).toBeVisible();
  await expect(balancePill(page)).toHaveAccessibleName(`Tus puntos en Casa: ${start + 1}`);
  await none.getByRole("button", { name: /^\d+ hechas?$/ }).click();
  await none.getByRole("button", pendingButton(title)).click();
  await expect(balancePill(page)).toHaveAccessibleName(`Tus puntos en Casa: ${start}`);
  await expect(card.getByRole("img", { name: /^Asignada a / })).toBeVisible();

  await deleteTask(page, title);
});

/** My points in «Casa», as the header pill says them. */
const balancePill = (page: Page) => page.getByRole("banner").getByRole("link", { name: /^Tus puntos en Casa: -?\d+$/ });
async function myPoints(page: Page) {
  const text = (await balancePill(page).textContent()) ?? "";
  return Number(text.match(/: (-?\d+)$/)![1]);
}
const pointsToast = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });

test("points: completing gives them (mine or someone else's), undoing takes them back", async ({ page }) => {
  const start = await myPoints(page);

  // My task, 1 point.
  await section(page, "Casa").getByRole("button", doneButton("Llamar al fontanero")).click();
  await expect(pointsToast(page, "+1 para ti")).toBeVisible();
  await expect(balancePill(page)).toHaveAccessibleName(`Tus puntos en Casa: ${start + 1}`);
  await section(page, "Casa").getByRole("button", { name: "1 hecha" }).click();
  await section(page, "Casa").getByRole("button", pendingButton("Llamar al fontanero")).click();
  await expect(balancePill(page)).toHaveAccessibleName(`Tus puntos en Casa: ${start}`);

  // Marcos' task, 3 points: they're his, my balance doesn't move.
  const overdue = page.getByRole("region", { name: /^Vencidas/ });
  await overdue.getByRole("button", doneButton("Arreglar la persiana")).click();
  await expect(pointsToast(page, "+3 para Marcos")).toBeVisible();
  await page.reload();
  await expect(balancePill(page)).toHaveAccessibleName(`Tus puntos en Casa: ${start}`);
  await section(page, "Casa").getByRole("button", { name: "1 hecha" }).click();
  await section(page, "Casa").getByRole("button", pendingButton("Arreglar la persiana")).click();
  await expect(overdue.getByRole("button", doneButton("Arreglar la persiana"))).toBeVisible();
});

test("points in the detail: 1 / 3 / 5, locked while the task is done", async ({ page }) => {
  const title = "Pagar el IBI";
  await taskLink(page, title).click();
  const sheet = page.getByRole("dialog", { name: title });
  const points = sheet.getByRole("group", { name: "Puntos" });
  await expect(points.getByRole("button", { name: "Grande: 3 puntos" })).toHaveAttribute("aria-pressed", "true");
  await points.getByRole("button", { name: "Muy grande: 5 puntos" }).click();
  await expect(points.getByRole("button", { name: "Muy grande: 5 puntos" })).toHaveAttribute("aria-pressed", "true");

  await sheet.getByRole("button", { name: "Marcar como hecha" }).click();
  await expect(pointsToast(page, "+5 para ti")).toBeVisible();
  await expect(points.getByRole("button", { name: "Grande: 3 puntos" })).toBeDisabled();
  await expect(sheet.getByRole("button", { name: /^Asignada a/ })).toBeDisabled();
  await expect(sheet).toContainText("Está hecha: para cambiar a quién está asignada o sus puntos, desmárcala.");

  // Back as it was.
  await sheet.getByRole("button", { name: "Hecha" }).click();
  await points.getByRole("button", { name: "Grande: 3 puntos" }).click();
  await expect(points.getByRole("button", { name: "Grande: 3 puntos" })).toHaveAttribute("aria-pressed", "true");
  await sheet.getByRole("button", { name: "Cerrar" }).click();
  await expect(page.getByRole("listitem").filter({ has: taskLink(page, title) })).toContainText("3 puntos");
});

test("quick add: «vale 5» sets the points chip, which can be changed", async ({ page }) => {
  const title = "Limpiar el horno";
  await page.getByRole("button", { name: /^Añadir tarea/ }).click();
  const sheet = page.getByRole("dialog", { name: "Nueva tarea" });
  await sheet.getByLabel("Qué hay que hacer").fill(`${title} vale 5`);
  await expect(sheet.getByRole("button", { name: "Puntos: 5 puntos. Cambiar" })).toBeVisible();
  await expect(sheet).toContainText(`Título: ${title}`);
  await sheet.getByRole("button", { name: "Puntos: 5 puntos. Cambiar" }).click();
  await page.getByRole("dialog", { name: "Puntos" }).getByRole("button", { name: "Grande · 3 puntos" }).click();
  await sheet.getByRole("button", { name: "Crear tarea" }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole("listitem").filter({ has: taskLink(page, title) })).toContainText("3 puntos");
  await deleteTask(page, title);
});

test("quick add by voice: hold + and talk", async ({ page }) => {
  const title = "Sacar la basura del garaje";
  await fakeSpeech(page, "Que Marcos saque la basura del garaje mañana a las nueve");
  const plus = page.getByRole("button", { name: /^Añadir tarea/ });
  await expect(plus).toHaveAccessibleName("Añadir tarea (mantén pulsado para dictar)");

  const box = (await plus.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  const sheet = page.getByRole("dialog", { name: "Nueva tarea" });
  await expect(sheet).toContainText("Escuchando… suelta para terminar");
  await expect(sheet).toContainText("Que Marcos saque la basura del garaje mañana a las nueve");
  await page.mouse.up();

  await expect(sheet).toContainText("Toca el micro para volver a dictar");
  await expect(sheet).toContainText(title);
  await expect(sheet).toContainText("Marcos");
  await expect(sheet).toContainText("Mañana · 09:00");
  await sheet.getByRole("button", { name: "Crear tarea" }).click();
  await expect(sheet).toBeHidden();
  await expect(section(page, "Casa")).toContainText(title);

  await deleteTask(page, title);
});

test("without speech recognition there is no mic, only text", async ({ page }) => {
  await fakeSpeech(page, null);
  const plus = page.getByRole("button", { name: /^Añadir tarea/ });
  await expect(plus).toHaveAccessibleName("Añadir tarea");
  await plus.click();
  const sheet = page.getByRole("dialog", { name: "Nueva tarea" });
  await expect(sheet.getByLabel("Qué hay que hacer")).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Dictar por voz" })).toHaveCount(0);
  await expect(sheet).not.toContainText("Truco");
  await sheet.getByRole("button", { name: "Cerrar" }).click();
  await expect(sheet).toBeHidden();
});

// ---------------------------------------------------------------------------
// Timeline (phase 5)
// ---------------------------------------------------------------------------

/** «Viernes 4» for today + `offset` days, in Madrid (as the Timeline labels days). */
function madridDayLabel(offset: number) {
  const date = new Date(e2eNow().getTime() + offset * 86_400_000);
  const parts = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", weekday: "long", day: "numeric" }).formatToParts(date);
  const weekday = parts.find((p) => p.type === "weekday")!.value;
  const day = parts.find((p) => p.type === "day")!.value;
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)} ${day}`;
}

const isSundayInMadrid = () =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", weekday: "short" }).format(e2eNow()) === "Sun";

/** A seed task on a neighbouring day of the same week: tomorrow's, or yesterday's on Sundays. */
const neighbour = () =>
  isSundayInMadrid()
    ? { title: "Arreglar la persiana", offset: -1 }
    : { title: "Llamar al fontanero", offset: 1 };

async function openTimeline(page: Page) {
  await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Timeline" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Timeline", exact: true })).toBeVisible();
}

test("timeline: today's tasks in order with the «now» line", async ({ page }) => {
  await openTimeline(page);
  await expect(page.getByText(`${madridDayLabel(0)} · Hoy`)).toBeVisible();
  const list = page.getByRole("list", { name: "Tareas del día" });
  await expect(list.getByText("AHORA")).toBeVisible();
  const titles = await list.getByRole("link").evaluateAll((links) => links.map((a) => a.textContent ?? ""));
  const order = ["Regar las plantas", "Comprar pan y fruta", "Bajar la basura y el reciclaje"].map((t) =>
    titles.findIndex((x) => x.includes(t)),
  );
  expect(order.every((i) => i >= 0)).toBe(true);
  expect([...order].sort((a, b) => a - b)).toEqual(order);
  await expect(list).toContainText("Lucía · hecha");
  await expect(list).toContainText("Marcos · se repite cada día");

  // Another day of the week from the strip.
  const { title, offset } = neighbour();
  await page.getByRole("button", { name: new RegExp(`^${madridDayLabel(offset)},`) }).click();
  await expect(list).toContainText(title);
  await expect(list.getByText("AHORA")).toHaveCount(0);
});

test("timeline: dragging a task to another day in the week view changes its date", async ({ page }) => {
  const { title, offset } = neighbour();
  await openTimeline(page);
  await page.getByRole("button", { name: "Semana", exact: true }).click();
  const today = page.getByRole("region", { name: `${madridDayLabel(0)} · Hoy` });
  const other = page.getByRole("region", { name: madridDayLabel(offset), exact: true });
  await expect(other).toContainText(title);

  async function dragRow(row: Locator, target: Locator, edge: "top" | "bottom") {
    await row.evaluate((el) => el.scrollIntoView({ block: "center" }));
    const from = (await row.boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2 + 10, { steps: 4 });
    const to = (await target.boundingBox())!;
    await page.mouse.move(to.x + to.width / 2, edge === "top" ? to.y + 12 : to.y + to.height - 12, { steps: 12 });
    await page.mouse.up();
  }

  await dragRow(other.getByRole("link", { name: `Abrir «${title}»` }), today, offset > 0 ? "bottom" : "top");
  await expect(today).toContainText(title);
  await expect(other).not.toContainText(title);

  // Same time, today.
  await today.getByRole("link", { name: `Abrir «${title}»` }).click();
  await expect(detail(page).getByRole("button", { name: /^Cuándo/ })).toContainText(/^Cuándo\s*Hoy · \d{2}:\d{2}/);
  await detail(page).getByRole("button", { name: "Cerrar" }).click();
  // Closing re-renders the page; don't start dragging in the middle of it.
  await expect(page).toHaveURL(/\/timeline\?vista=semana$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await dragRow(today.getByRole("link", { name: `Abrir «${title}»` }), other, offset > 0 ? "top" : "bottom");
  await expect(other).toContainText(title);
  await expect(today).not.toContainText(title);
  // The screen updates before the server does: check it was saved.
  await page.reload();
  await expect(page.getByRole("region", { name: madridDayLabel(offset), exact: true })).toContainText(title);
});

test("timeline: the week view is kept in the URL and survives a reload", async ({ page }) => {
  await openTimeline(page);
  await page.getByRole("button", { name: "Semana", exact: true }).click();
  await expect(page).toHaveURL(/\/timeline\?vista=semana$/);
  await page.reload();
  await expect(page.getByRole("button", { name: "Semana", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Día", exact: true }).click();
  await expect(page).toHaveURL(/\/timeline$/);
});

test("timeline: arrows change the week and the date goes back to today", async ({ page }) => {
  await openTimeline(page);
  await page.getByRole("link", { name: "Semana siguiente" }).click();
  await expect(page).toHaveURL(/\/timeline\?semana=\d{4}-\d{2}-\d{2}$/);
  await expect(page.getByRole("list", { name: "Tareas del día" }).getByText("AHORA")).toHaveCount(0);
  await page.getByRole("link", { name: /Volver a hoy$/ }).click();
  await expect(page).toHaveURL(/\/timeline$/);
  await expect(page.getByText(`${madridDayLabel(0)} · Hoy`)).toBeVisible();
});

// ---------------------------------------------------------------------------
// Notifications (phase 6)
// ---------------------------------------------------------------------------

const bell = (page: Page) => page.getByRole("banner").getByRole("button", { name: /^Avisos/ });
const inbox = (page: Page) => page.getByRole("dialog", { name: "Avisos" });

async function clearInbox(page: Page) {
  await bell(page).click();
  const markAll = inbox(page).getByRole("button", { name: "Marcar leído" });
  if (await markAll.isVisible()) await markAll.click();
  await expect(bell(page)).toHaveAccessibleName("Avisos");
  await inbox(page).getByRole("button", { name: "Cerrar avisos" }).click();
}

test("avisos: an assignment shows up in the bell and can be reassigned", async ({ page, browser }) => {
  test.slow(); // A second sign-in.
  const title = "Llevar el coche al taller";
  await clearInbox(page);

  // Marcos gives Andrés' task to Patricia.
  const marcos = await newSignedOutPage(browser);
  await signInAs(marcos, "marcos@e2e.test");
  await marcos.getByRole("link", { name: `Abrir «${title}»` }).click();
  await marcos.getByRole("dialog").first().getByRole("button", { name: /^Asignada a/ }).click();
  await marcos.getByRole("dialog", { name: "Asignada a" }).getByRole("button", { name: "Patricia", exact: true }).click();

  // Patricia's bell updates by itself.
  await expect(bell(page)).toHaveAccessibleName("Avisos, 1 sin leer", { timeout: 10_000 });
  await bell(page).click();
  const item = inbox(page).getByRole("listitem").filter({ hasText: `Marcos te ha asignado ${title}` });
  await expect(item).toBeVisible();

  // «Reasignar» gives it back to Andrés.
  await item.getByRole("button", { name: "Reasignar" }).click();
  await page.getByRole("dialog", { name: "Reasignar a…" }).getByRole("button", { name: "Andrés", exact: true }).click();
  // Opening the picker (a modal) closed the panel; the bell is clear now.
  await expect(bell(page)).toHaveAccessibleName("Avisos");
  await bell(page).click();
  await expect(item).toContainText("Respondido");
  await inbox(page).getByRole("button", { name: "Cerrar avisos" }).click();
  await expect(section(page, "Coche").getByRole("img", { name: "Asignada a Andrés" })).toBeVisible();
});

test("avisos: settings are saved and kept", async ({ page }) => {
  await page.goto("/ajustes");
  const comments = page.getByRole("switch", { name: /^Comentarios/ });
  await expect(comments).toHaveAttribute("aria-checked", "true");
  await comments.click();
  await page.getByRole("button", { name: "1 h", exact: true }).click();
  await page.getByRole("switch", { name: /^Horario silencioso/ }).click();
  await expect(page.getByLabel("Desde")).toHaveValue("23:00");
  await expect(page.getByLabel("Hasta")).toHaveValue("08:00");

  await page.reload();
  await expect(comments).toHaveAttribute("aria-checked", "false");
  await expect(page.getByRole("button", { name: "1 h", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Desde")).toHaveValue("23:00");

  // Back to the defaults.
  await comments.click();
  await page.getByRole("button", { name: "30 min", exact: true }).click();
  await page.getByRole("switch", { name: /^Horario silencioso/ }).click();
  await expect(page.getByLabel("Desde")).toHaveCount(0);
  await page.reload();
  await expect(comments).toHaveAttribute("aria-checked", "true");
});

test("avisos: the cron endpoint needs its secret and creates due reminders", async ({ page, request }) => {
  expect((await request.post("/api/cron/tick")).status()).toBe(401);
  expect((await request.post("/api/cron/tick", { headers: { authorization: "Bearer wrong" } })).status()).toBe(401);

  // A task of mine due in 10 minutes, with the default 30-minute reminder.
  const at = new Date(e2eNow().getTime() + 10 * 60_000);
  const hhmm = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit", hour12: false }).format(at);
  const title = "Probar el cron";
  await clearInbox(page);
  await page.getByRole("button", { name: /^Añadir tarea/ }).click();
  const sheet = page.getByRole("dialog", { name: "Nueva tarea" });
  await sheet.getByLabel("Qué hay que hacer").fill(`probar el cron a las ${hhmm}`);
  await expect(sheet.getByRole("button", { name: "Aviso: 30 min antes. Cambiar" })).toBeVisible();
  await sheet.getByRole("button", { name: "Crear tarea" }).click();
  await expect(sheet).toBeHidden();

  const tick = await request.post("/api/cron/tick", { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
  expect(tick.status()).toBe(200);
  expect((await tick.json()).reminders).toBeGreaterThanOrEqual(1);

  await expect(bell(page)).toHaveAccessibleName(/^Avisos, \d+ sin leer$/, { timeout: 10_000 });
  await bell(page).click();
  await expect(inbox(page)).toContainText(`Recordatorio: ${title} vence en 30 min`);
  await inbox(page).getByRole("button", { name: "Cerrar avisos" }).click();
  await deleteTask(page, title);
});

// ---------------------------------------------------------------------------
// Resumen (phase 7)
// ---------------------------------------------------------------------------

test("resumen: weekly recap, people, what's left and the week arrows", async ({ page }) => {
  await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Resumen" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Resumen", exact: true })).toBeVisible();

  await expect(page.getByRole("region", { name: "LOGRADO ESTA SEMANA" })).toContainText(/\d+\s*de \d+ tareas? hechas?/);
  const people = page.getByRole("region", { name: "Por persona" });
  for (const name of ["Patricia", "Marcos", "Lucía", "Andrés"]) await expect(people).toContainText(name);

  // Everyone's points of the week, in the members' order: Marcos' 3-point task adds 3 to his row.
  await expect(people).toContainText("Tareas · puntos de la semana");
  const pointsOf = async (name: string) => {
    const text = await people.getByRole("listitem").filter({ hasText: name }).getByText(/^\d+ puntos?$/).textContent();
    return Number(text!.match(/\d+/)![0]);
  };
  const marcos = await pointsOf("Marcos");
  await page.goto(`${CASA}/tareas`);
  const overdue = page.getByRole("region", { name: /^Vencidas/ });
  await overdue.getByRole("button", doneButton("Arreglar la persiana")).click();
  await expect(pointsToast(page, "+3 para Marcos")).toBeVisible();
  await page.goto(`${CASA}/resumen`);
  expect(await pointsOf("Marcos")).toBe(marcos + 3);
  await expect(people.getByRole("listitem").first()).toContainText("Patricia");
  await page.goto(`${CASA}/tareas`);
  await section(page, "Casa").getByRole("button", { name: /^\d+ hechas?$/ }).click();
  await section(page, "Casa").getByRole("button", pendingButton("Arreglar la persiana")).click();
  await expect(overdue.getByRole("button", doneButton("Arreglar la persiana"))).toBeVisible();
  await page.goto(`${CASA}/resumen`);

  // «Lo que falta» opens the task.
  const missing = page.getByRole("region", { name: "Lo que falta" });
  await missing.getByRole("link", { name: /Comprar pan y fruta/ }).click();
  await expect(page).toHaveURL(/\/tareas\?tarea=/);
  await expect(page.getByRole("dialog", { name: "Comprar pan y fruta" })).toBeVisible();
  await page.getByRole("dialog").first().getByRole("button", { name: "Cerrar" }).click();

  // Arrows: back one week, and «next» is disabled on the current week.
  await page.goto(`${CASA}/resumen`);
  await expect(page.getByText("Esta semana", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Semana siguiente" })).toBeDisabled();
  await page.getByRole("link", { name: "Semana anterior" }).click();
  await expect(page).toHaveURL(/\/resumen\?semana=\d{4}-\d{2}-\d{2}$/);
  await expect(page.getByText("Semana pasada", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "LOGRADO ESA SEMANA" })).toBeVisible();
  await page.getByRole("link", { name: "Semana siguiente" }).click();
  await expect(page.getByText("Esta semana", { exact: true })).toBeVisible();
});

test("resumen: «Repartir tareas» lands on Tareas filtered by that person", async ({ page }) => {
  // The e2e copy of Marcos (see e2e/global-setup.ts).
  await page.goto(`${CASA}/tareas?persona=e2exu0000000002`);
  await expect(page.getByRole("button", { name: "Quitar filtro Marcos" })).toBeVisible();
  await expect(taskLink(page, "Bajar la basura y el reciclaje")).toBeVisible();
  await expect(taskLink(page, "Llamar al fontanero")).toHaveCount(0);
});
