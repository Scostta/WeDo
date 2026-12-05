import { expect, test } from "@playwright/test";
import { formError, goToTab, groupButton, header, requestLogin, signInWithCode } from "./helpers";

// The e2e copy of the seed group (see e2e/global-setup.ts).
const SEED_CODE = "TEST-E2E2";

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("protected pages send you to login and back", async ({ page }) => {
    await page.goto("/grupo");
    await expect(page).toHaveURL(/\/login\?next=%2Fgrupo$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Entra en WeDo");
  });

  test("the link in the email signs you in", async ({ page }) => {
    const { link } = await requestLogin(page, "andres@e2e.test");
    // Opening the link alone doesn't use the code (mail scanners open links too).
    await page.goto(link);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Entra en WeDo");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL(/\/tareas$/);
    await expect(groupButton(page)).toHaveAccessibleName(/Casa$/);
  });

  test("a wrong code shows an error", async ({ page }) => {
    await requestLogin(page, "lucia@e2e.test");
    await page.getByLabel("Código").fill("000000");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(formError(page)).toHaveText("Código incorrecto o caducado.");
  });

  // Two new people, so the seed group "Casa" is never touched.
  test("people create groups, join one with its code and switch between them", async ({ page, browser }) => {
    test.slow(); // Two sign-ins and several navigations.
    const run = Date.now();
    const trip = `Viaje ${run}`;
    const flat = `Piso ${run}`;

    // Ana: no groups yet, so she lands on the start screen and creates one.
    await signInWithCode(page, `ana-${run}@e2e.test`);
    await expect(page).toHaveURL(/\/empezar$/);
    await page.getByLabel("Nombre del grupo").fill(trip);
    await page.getByLabel("Tu nombre en el grupo").fill("Ana");
    await page.getByRole("button", { name: "Crear grupo" }).click();
    await expect(page).toHaveURL(/\/tareas$/);
    await expect(groupButton(page)).toHaveAccessibleName(`Cambiar de grupo. Grupo actual: ${trip}`);

    await page.goto("/grupo");
    const codeLabel = await page.getByLabel(/^Código del grupo: /).getAttribute("aria-label");
    const code = codeLabel!.replace("Código del grupo: ", "");
    expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);

    // Bruno: creates his own group, then joins Ana's with the code typed sloppily.
    const bruno = await (await browser.newContext({ storageState: { cookies: [], origins: [] } })).newPage();
    await signInWithCode(bruno, `bruno-${run}@e2e.test`);
    await bruno.getByLabel("Nombre del grupo").fill(flat);
    await bruno.getByLabel("Tu nombre en el grupo").fill("Bruno");
    await bruno.getByRole("button", { name: "Crear grupo" }).click();
    await expect(groupButton(bruno)).toHaveAccessibleName(`Cambiar de grupo. Grupo actual: ${flat}`);

    await groupButton(bruno).click();
    const switcher = bruno.getByRole("dialog", { name: "Tus grupos" });
    await switcher.getByRole("link", { name: "Unirme con un código" }).click();
    await bruno.getByLabel("Código del grupo").fill(code.toLowerCase().replace("-", " "));
    await expect(bruno.getByLabel("Tu nombre en el grupo")).toHaveValue("Bruno");
    await bruno.getByRole("button", { name: "Unirme" }).click();
    await expect(bruno).toHaveURL(/\/tareas$/);
    await expect(groupButton(bruno)).toHaveAccessibleName(`Cambiar de grupo. Grupo actual: ${trip}`);

    // Visit Grupo and come back, so that tab is kept alive by the client router.
    await goToTab(bruno, "Grupo");
    await expect(bruno.getByRole("list", { name: "Miembros" })).toContainText("Ana");
    await goToTab(bruno, "Tareas");

    // Both groups in the switcher; go back to his own.
    await groupButton(bruno).click();
    await expect(switcher.getByRole("button", { name: new RegExp(trip) })).toHaveAttribute("aria-pressed", "true");
    await expect(switcher.getByRole("button", { name: new RegExp(trip) })).toContainText("2 miembros");
    await switcher.getByRole("button", { name: new RegExp(flat) }).click();
    await expect(switcher).toBeHidden();
    await expect(groupButton(bruno)).toHaveAccessibleName(`Cambiar de grupo. Grupo actual: ${flat}`);

    // The other tabs show the new group too (no stale header in kept-alive tabs).
    await goToTab(bruno, "Grupo");
    await expect(groupButton(bruno)).toHaveAccessibleName(`Cambiar de grupo. Grupo actual: ${flat}`);
    await expect(bruno.getByRole("list", { name: "Miembros" })).toHaveText(/Bruno \(tú\)/);
    await expect(bruno.getByRole("list", { name: "Miembros" })).not.toContainText("Ana");
  });

  test("an unknown code is rejected", async ({ page }) => {
    await signInWithCode(page, `bad-${Date.now()}@e2e.test`);
    await page.goto("/empezar?modo=unirme");
    await page.getByLabel("Código del grupo").fill("ZZZZ-9999");
    await page.getByLabel("Tu nombre en el grupo").fill("Ana");
    await page.getByRole("button", { name: "Unirme" }).click();
    await expect(formError(page)).toContainText("Ese código no existe");
  });

  test("the invite link opens the join form with the code", async ({ page }) => {
    await page.goto(`/empezar?modo=unirme&codigo=${SEED_CODE}`);
    await expect(page).toHaveURL(/\/login\?next=/);
    const { code } = await requestLogin(page, `link-${Date.now()}@e2e.test`, { open: false });
    await page.getByLabel("Código").fill(code);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL(/\/empezar\?modo=unirme&codigo=TEST-E2E2$/);
    await expect(page.getByLabel("Código del grupo")).toHaveValue(SEED_CODE);
  });
});

test.describe("as Patricia", () => {
  test("Grupo lists the members and the invite code", async ({ page }) => {
    await page.goto("/grupo");
    const members = page.getByRole("list", { name: "Miembros" });
    // The seed members (someone may have joined «Casa» by hand: don't count exactly).
    for (const name of ["Patricia (tú)", "Marcos", "Lucía", "Andrés"]) await expect(members).toContainText(name);
    await expect(members.getByRole("listitem").first()).toContainText("Admin");
    await expect(page.getByLabel(`Código del grupo: ${SEED_CODE}`)).toBeVisible();
  });

  test("Grupo tab switches to Categorías", async ({ page }) => {
    await page.goto("/grupo");
    const tabs = page.getByRole("navigation", { name: "Secciones del grupo" });
    await tabs.getByRole("link", { name: "Categorías" }).click();
    await expect(page).toHaveURL(/\/grupo\?vista=categorias$/);
    await expect(tabs.getByRole("link", { name: "Categorías" })).toHaveAttribute("aria-current", "page");
  });
});

test.describe("profile menu", () => {
  // Own session, so signing out doesn't touch the shared one.
  test.use({ storageState: { cookies: [], origins: [] } });

  test("shows the role and signs out", async ({ page }) => {
    await signInWithCode(page, "patricia@e2e.test");
    await header(page).getByRole("button", { name: "Tu perfil y ajustes" }).click();
    const menu = page.getByRole("dialog", { name: "Perfil y ajustes" });
    await expect(menu).toContainText("Admin de Casa");
    await expect(menu.getByRole("link", { name: "Invitar a Casa" })).toBeVisible();
    await menu.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/tareas");
    await expect(page).toHaveURL(/\/login/);
  });
});
