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
  // Not a repeating task: completing one of those also creates the next one.
  const title = "Llamar al fontanero";
  const casa = section(page, "Casa");
  await expect(casa.getByRole("button", doneButton(title))).toBeVisible();

  const marcos = await (await browser.newContext({ storageState: { cookies: [], origins: [] } })).newPage();
  await signInWithCode(marcos, "marcos@e2e.test");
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
  const date = new Date(Date.now() + offset * 86_400_000);
  const parts = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", weekday: "long", day: "numeric" }).formatToParts(date);
  const weekday = parts.find((p) => p.type === "weekday")!.value;
  const day = parts.find((p) => p.type === "day")!.value;
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)} ${day}`;
}

const isSundayInMadrid = () =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", weekday: "short" }).format(new Date()) === "Sun";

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
