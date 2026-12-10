import { expect, newSignedOutPage, test, type Page } from "./test";
import { deviceCode, formError, goToTab, groupButton, header, serviceClient, signInAs, CASA } from "./helpers";

// The e2e copy of the seed group (see e2e/global-setup.ts).
const SEED_CODE = "TEST-E2E2";

/** Step 1 of /grupos/nuevo: group name, my name and the others. */
async function fillNewGroup(page: Page, name: string, me: string | null, others: string[]) {
  await page.getByLabel("Nombre del grupo").fill(name);
  if (me !== null) await page.getByLabel("Tu nombre", { exact: true }).fill(me);
  for (const [i, other] of others.entries()) {
    if (i > 0) await page.getByRole("button", { name: "Añadir participante" }).click();
    await page.getByLabel(`Participante ${i + 1}`, { exact: true }).fill(other);
  }
}

/** The invite link shown on the share card. */
async function inviteLink(page: Page) {
  const share = page.getByRole("region", { name: "Invita a los demás" });
  await expect(share.getByRole("img", { name: /^Código QR para unirse a / })).toBeVisible();
  const text = await share.locator("p", { hasText: "/unirse/" }).textContent();
  const path = text!.slice(text!.indexOf("/unirse/"));
  expect(path).toMatch(/^\/unirse\/[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  return path;
}

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("protected pages send you to the welcome page", async ({ page }) => {
    await page.goto(`${CASA}/grupo`);
    await expect(page).toHaveURL(/\/bienvenida$/);
    await expect(page.getByRole("link", { name: "Crear un grupo" })).toBeVisible();
    // Old addresses still lead somewhere useful.
    await page.goto("/login");
    await expect(page).toHaveURL(/\/bienvenida$/);
    await page.goto(`/empezar?modo=unirme&codigo=${SEED_CODE}`);
    await expect(page).toHaveURL(new RegExp(`/unirse/${SEED_CODE}$`));
  });

  // New people and groups, so the seed group «Casa» is never touched.
  test("create a group without an account, share it and join from the link", async ({ page, browser }) => {
    test.slow(); // Three people and several navigations.
    const trip = `Viaje ${Date.now()}`;

    // Ana: no account, creates a group with Bruno and Carla in it.
    await page.goto("/bienvenida");
    await page.getByRole("link", { name: "Crear un grupo" }).click();
    await fillNewGroup(page, trip, "Ana", ["Bruno", "Carla"]);
    await page.getByRole("button", { name: "Crear grupo de 3" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`«${trip}» está listo`);
    const link = await inviteLink(page);
    await expect(page.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=/);
    await page.getByRole("link", { name: "Ir al grupo" }).click();
    await expect(page).toHaveURL(/\/tareas$/);
    await expect(groupButton(page)).toHaveAccessibleName(`Volver a tus grupos: ${trip}`);

    // Bruno opens the link on his phone and picks his name.
    const bruno = await newSignedOutPage(browser);
    await bruno.goto(link);
    await expect(bruno.getByRole("heading", { level: 1 })).toHaveText(`Únete a «${trip}»`);
    const people = bruno.getByRole("list", { name: "Participantes" });
    await expect(people).toContainText("AnaYa está dentro");
    await people.getByRole("button", { name: "Soy Bruno" }).click();
    await expect(bruno).toHaveURL(/\/tareas$/);
    await expect(groupButton(bruno)).toHaveAccessibleName(`Volver a tus grupos: ${trip}`);

    // Someone else can't be Bruno now; Dani isn't on the list and adds himself.
    const dani = await newSignedOutPage(browser);
    await dani.goto(link);
    const list = dani.getByRole("list", { name: "Participantes" });
    await expect(list.getByRole("button", { name: "Soy Bruno" })).toHaveCount(0);
    await expect(list).toContainText("BrunoYa está dentro");
    await dani.getByRole("button", { name: "No estoy en la lista" }).click();
    await dani.getByLabel("No estoy en la lista. Me llamo…").fill("carla");
    await dani.getByRole("button", { name: "Entrar en el grupo" }).click();
    await expect(formError(dani)).toContainText("Ya hay alguien llamado carla. Si eres tú, elígelo en la lista.");
    await dani.getByLabel("No estoy en la lista. Me llamo…").fill("Dani");
    await dani.getByRole("button", { name: "Entrar en el grupo" }).click();
    await expect(dani).toHaveURL(/\/tareas$/);

    // Ana sees who is in and who hasn't opened the link yet.
    await goToTab(page, "Grupo");
    await page.getByRole("navigation", { name: "Secciones del grupo" }).getByRole("link", { name: "Miembros" }).click();
    const members = page.getByRole("list", { name: "Miembros" });
    await expect(members).toContainText("Ana (tú)Admin");
    await expect(members).toContainText("BrunoMiembro");
    await expect(members).toContainText("CarlaAún no ha entrado");
    await expect(members).toContainText("DaniMiembro");
  });

  test("a broken link says so", async ({ page }) => {
    await page.goto("/unirse/ZZZZ-9999");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Este enlace no funciona");
  });

  test("a device code opens the same account once", async ({ page, browser }) => {
    const code = await deviceCode("andres@e2e.test");
    // Opening the link alone doesn't use the code (link scanners open links too).
    await page.goto(`/dispositivo/${code}`);
    await page.reload();
    await page.getByRole("button", { name: "Entrar como Andrés" }).click();
    await expect(page).toHaveURL(/\/tareas$/);
    await expect(groupButton(page)).toHaveAccessibleName("Volver a tus grupos: Casa");

    const other = await newSignedOutPage(browser);
    await other.goto("/bienvenida");
    await other.getByText("Ya uso WeDo en otro dispositivo").click();
    await other.getByLabel("Código de acceso").fill(code.toLowerCase().replace("-", " "));
    await other.getByRole("button", { name: "Entrar" }).click();
    await expect(formError(other)).toContainText("Código incorrecto o caducado");
  });
});

test.describe("as Patricia", () => {
  test("Grupo lists the members and the invite link", async ({ page }) => {
    await page.goto(`${CASA}/grupo?vista=miembros`);
    const members = page.getByRole("list", { name: "Miembros" });
    // The seed members (someone may have joined «Casa» by hand: don't count exactly).
    for (const name of ["Patricia (tú)", "Marcos", "Lucía", "Andrés"]) await expect(members).toContainText(name);
    await expect(members.getByRole("listitem").first()).toContainText("Admin");
    const share = page.getByRole("region", { name: "Invita a los demás" });
    await expect(share).toContainText(`/unirse/${SEED_CODE}`);
    await share.getByRole("button", { name: "QR" }).click();
    await expect(share.getByRole("img", { name: "Código QR para unirse a Casa" })).toBeVisible();
  });

  test("Grupo tab switches to Categorías", async ({ page }) => {
    await page.goto(`${CASA}/grupo`);
    const tabs = page.getByRole("navigation", { name: "Secciones del grupo" });
    await tabs.getByRole("link", { name: "Categorías" }).click();
    await expect(page).toHaveURL(/\/grupo\?vista=categorias$/);
    await expect(tabs.getByRole("link", { name: "Categorías" })).toHaveAttribute("aria-current", "page");
  });
});

test.describe("groups of someone signed in", () => {
  // Own session: creates groups and joins as Patricia's copy without touching the shared one.
  test.use({ storageState: { cookies: [], origins: [] } });

  test("join another group from its link, switch in /grupos, add and remove participants", async ({ page, browser }) => {
    test.slow();
    const flat = `Piso ${Date.now()}`;

    // Eva (new, no account) creates a group with «Patricia» in it and assigns her a task right away.
    const eva = await newSignedOutPage(browser);
    await eva.goto("/grupos/nuevo");
    await fillNewGroup(eva, flat, "Eva", ["Patricia"]);
    await eva.getByRole("button", { name: "Crear grupo de 2" }).click();
    const link = await inviteLink(eva);
    const pb = serviceClient();
    const group = await pb.collection("groups").getFirstListItem(pb.filter("name = {:flat}", { flat }));
    const placeholder = await pb
      .collection("group_members")
      .getFirstListItem(pb.filter("group = {:g} && display_name = 'Patricia'", { g: group.id }));
    await pb.collection("tasks").create({
      group: group.id,
      title: "Comprar bombillas",
      assignee: placeholder.user,
      created_by: placeholder.user,
      remind_minutes: -1,
    });

    // Patricia (already in «Casa») opens it: her account gets that place and its task.
    await signInAs(page, "patricia@e2e.test");
    await page.goto(link);
    await page.getByRole("list", { name: "Participantes" }).getByRole("button", { name: "Soy Patricia" }).click();
    await expect(groupButton(page)).toHaveAccessibleName(`Volver a tus grupos: ${flat}`);
    await expect(page.getByRole("link", { name: "Abrir «Comprar bombillas»" })).toBeVisible();

    // Both groups in /grupos; back to «Casa».
    await groupButton(page).click();
    await expect(page).toHaveURL(/\/grupos$/);
    const groups = page.getByRole("list", { name: "Tus grupos" });
    await expect(groups.getByRole("link", { name: new RegExp(flat) })).toContainText("2 personas");
    await groups.getByRole("link", { name: /^Casa / }).click();
    await expect(page).toHaveURL(/\/tareas$/);
    await expect(groupButton(page)).toHaveAccessibleName("Volver a tus grupos: Casa");

    // In the new group, Eva adds someone and removes them again.
    await eva.goto(`/${group.id}/grupo?vista=miembros`);
    await eva.getByRole("button", { name: "Añadir participante" }).click();
    await eva.getByLabel("Nombre del participante").fill("Gus");
    await eva.getByRole("button", { name: "Añadir", exact: true }).click();
    const members = eva.getByRole("list", { name: "Miembros" });
    await expect(members).toContainText("GusAún no ha entrado");
    await members.getByRole("button", { name: /^Gus/ }).click();
    await eva.getByRole("dialog", { name: "Gus" }).getByRole("button", { name: "Quitar a Gus del grupo" }).click();
    await expect(members).not.toContainText("Gus");
    await expect(members).toContainText("PatriciaMiembro");
  });

  test("«Ha cambiado de móvil» frees someone to pick their name again", async ({ page, browser }) => {
    const home = `Casa ${Date.now()}`;
    await page.goto("/grupos/nuevo");
    await fillNewGroup(page, home, "Hugo", ["Irene"]);
    await page.getByRole("button", { name: "Crear grupo de 2" }).click();
    const link = await inviteLink(page);
    const pb = serviceClient();
    const group = await pb.collection("groups").getFirstListItem(pb.filter("name = {:home}", { home }));

    const irene = await newSignedOutPage(browser);
    await irene.goto(link);
    await irene.getByRole("button", { name: "Soy Irene" }).click();
    await expect(irene).toHaveURL(/\/tareas$/);

    await page.goto(`/${group.id}/grupo?vista=miembros`);
    const members = page.getByRole("list", { name: "Miembros" });
    await members.getByRole("button", { name: /^Irene/ }).click();
    await page.getByRole("dialog", { name: "Irene" }).getByRole("button", { name: "Irene ha cambiado de móvil" }).click();
    await expect(members).toContainText("IreneAún no ha entrado");

    const newPhone = await newSignedOutPage(browser);
    await newPhone.goto(link);
    await newPhone.getByRole("button", { name: "Soy Irene" }).click();
    await expect(groupButton(newPhone)).toHaveAccessibleName(`Volver a tus grupos: ${home}`);
  });

  test("group settings: rename and pick the emoji from Grupo › ⚙", async ({ page }) => {
    const name = `Grupo ${Date.now()}`;
    await page.goto("/grupos/nuevo");
    // Typing something that isn't an emoji does nothing; an emoji replaces the initial.
    await page.getByLabel("Emoji del grupo").fill("x");
    await expect(page.getByLabel("Emoji del grupo")).toHaveValue("");
    await page.getByLabel("Emoji del grupo").fill("🧳");
    await expect(page.getByLabel("Emoji del grupo")).toHaveValue("🧳");
    await fillNewGroup(page, name, "Olga", []);
    await page.getByRole("button", { name: "Crear grupo" }).click();
    await page.getByRole("link", { name: "Ir al grupo" }).click();
    await expect(page).toHaveURL(/\/[a-z0-9]{15}\/tareas$/);

    await goToTab(page, "Grupo");
    await page.getByRole("button", { name: "Ajustes del grupo" }).click();
    const settings = page.getByRole("dialog", { name: "Ajustes del grupo" });
    const editor = settings.getByRole("region", { name: "Nombre e icono del grupo" });
    await expect(editor.getByLabel("Emoji del grupo")).toHaveValue("🧳");
    await editor.getByLabel("Nombre del grupo").fill(`${name} bis`);
    await editor.getByLabel("Nombre del grupo").press("Enter");
    await expect(editor).toContainText("Guardado");
    await expect(groupButton(page)).toHaveAccessibleName(`Volver a tus grupos: ${name} bis`);
    // Another emoji replaces it (as typed after the old one on a keyboard).
    await editor.getByLabel("Emoji del grupo").fill("🧳🏠");
    await expect(editor.getByLabel("Emoji del grupo")).toHaveValue("🏠");
    await expect(editor).toContainText("Guardado");

    await page.keyboard.press("Escape");
    await expect(settings).toBeHidden();

    await groupButton(page).click();
    await expect(page.getByRole("list", { name: "Tus grupos" })).toContainText(`${name} bis`);
  });

  test("group settings from the list: press and hold or right click; only admins delete; make admin", async ({ page, browser }) => {
    const name = `Borrable ${Date.now()}`;
    await page.goto("/grupos/nuevo");
    await fillNewGroup(page, name, "Pilar", ["Quique"]);
    await page.getByRole("button", { name: "Crear grupo de 2" }).click();
    const link = await inviteLink(page);

    // Quique joins: he sees the settings but can't delete.
    const quique = await newSignedOutPage(browser);
    await quique.goto(link);
    await quique.getByRole("button", { name: "Soy Quique" }).click();
    await expect(quique).toHaveURL(/\/tareas$/);
    await quique.goto("/grupos");
    await quique.getByRole("list", { name: "Tus grupos" }).getByRole("link", { name: new RegExp(`^${name}`) }).click({ button: "right" });
    const his = quique.getByRole("dialog", { name: "Ajustes del grupo" });
    await expect(his).toContainText("Solo quien administra el grupo puede borrarlo.");
    await expect(his.getByRole("button", { name: "Borrar el grupo" })).toHaveCount(0);

    // Pilar makes him admin from Grupo › Miembros; then he can delete too.
    const pb = serviceClient();
    const group = await pb.collection("groups").getFirstListItem(pb.filter("name = {:name}", { name }));
    await page.goto(`/${group.id}/grupo?vista=miembros`);
    await page.getByRole("list", { name: "Miembros" }).getByRole("button", { name: /^Quique/ }).click();
    await page.getByRole("dialog", { name: "Quique" }).getByRole("button", { name: "Hacer admin a Quique" }).click();
    await expect(page.getByRole("list", { name: "Miembros" })).toContainText("QuiqueAdmin");
    await quique.reload();
    await quique.getByRole("list", { name: "Tus grupos" }).getByRole("link", { name: new RegExp(`^${name}`) }).click({ button: "right" });
    await expect(quique.getByRole("dialog", { name: "Ajustes del grupo" }).getByRole("button", { name: "Borrar el grupo" })).toBeVisible();

    // Pilar (admin) presses and holds her card: the settings open, the group doesn't.
    await page.goto("/grupos");
    const card = page.getByRole("list", { name: "Tus grupos" }).getByRole("link", { name: new RegExp(`^${name}`) });
    await card.hover();
    await page.mouse.down();
    await page.waitForTimeout(700);
    await page.mouse.up();
    const mine = page.getByRole("dialog", { name: "Ajustes del grupo" });
    await expect(mine).toBeVisible();
    await expect(page).toHaveURL(/\/grupos$/);

    await mine.getByRole("button", { name: "Borrar el grupo" }).click();
    const confirm = mine.getByRole("button", { name: "Borrar para siempre" });
    await expect(confirm).toBeDisabled();
    await mine.getByLabel(`Escribe «${name}» para confirmar`).fill(name.toLowerCase());
    await confirm.click();
    await expect(mine).toBeHidden({ timeout: 10_000 });
    await expect(page).toHaveURL(/\/grupos$/);
    // It was her only group: the empty list.
    await expect(page.getByRole("heading", { name: "Crea tu primer grupo" })).toBeVisible();
    expect(await pb.collection("groups").getFullList({ filter: pb.filter("name = {:name}", { name }) })).toEqual([]);
  });
});

test.describe("profile menu", () => {
  // Own session, so signing out doesn't touch the shared one.
  test.use({ storageState: { cookies: [], origins: [] } });

  test("shows the role and signs out of this device", async ({ page }) => {
    await signInAs(page, "patricia@e2e.test");
    await header(page).getByRole("button", { name: "Tu perfil y ajustes" }).click();
    const menu = page.getByRole("dialog", { name: "Perfil y ajustes" });
    await expect(menu).toContainText("Admin de Casa");
    await expect(menu.getByRole("link", { name: "Invitar a Casa" })).toBeVisible();

    // «Ayuda» is its own page, not a part of Ajustes.
    await menu.getByRole("link", { name: "Ayuda" }).click();
    await expect(page).toHaveURL(/\/ayuda$/);
    await expect(page.getByRole("heading", { level: 1, name: "Ayuda" })).toBeVisible();
    await page.getByText("¿Puedo añadir tareas hablando?").click();
    await expect(page.getByText(/mantén pulsado el botón \+/)).toBeVisible();
    await page.goto("/ajustes");
    await expect(page.getByRole("heading", { level: 1, name: "Ajustes" })).toBeVisible();
    await expect(page.getByText("¿Puedo añadir tareas hablando?")).toHaveCount(0);
    // Ajustes is only notifications now; the account lives in Cuenta.
    await expect(page.getByText("Tu foto")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Crear código" })).toHaveCount(0);
    await page.getByRole("link", { name: /^Tu cuenta/ }).click();
    await expect(page).toHaveURL(/\/cuenta$/);

    await page.goto(`${CASA}/tareas`);
    await header(page).getByRole("button", { name: "Tu perfil y ajustes" }).click();
    await menu.getByRole("button", { name: "Salir de este dispositivo" }).click();
    await expect(page).toHaveURL(/\/bienvenida$/);
    await page.goto(`${CASA}/tareas`);
    await expect(page).toHaveURL(/\/bienvenida$/);
  });

  test("a profile photo from the gallery shows for the group, and can be removed", async ({ page }) => {
    await signInAs(page, "andres@e2e.test");
    // From the profile menu's «Tu cuenta», not Ajustes.
    await page.goto(`${CASA}/tareas`);
    await header(page).getByRole("button", { name: "Tu perfil y ajustes" }).click();
    await page.getByRole("dialog", { name: "Perfil y ajustes" }).getByRole("link", { name: "Tu cuenta" }).click();
    await expect(page).toHaveURL(/\/cuenta$/);
    await expect(page.getByRole("heading", { level: 1, name: "Cuenta" })).toBeVisible();
    const card = page.getByText("Tu foto").locator("xpath=ancestor::div[contains(@class,'rounded-card')][1]");
    await expect(card.getByRole("img")).toHaveCount(0);

    // A 64×48 PNG, as if picked from the gallery.
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAEAAAAAwCAIAAAAuKetIAAAAs0lEQVR4nO3PiUEBAABGYUspHSpEKkquckSndEdv3DeMFQzwfxt8BYqyI7tSkj3ZlwM5lLIcybGcSEWqUpNTqUtDzqQp53Ihl9KStlzJtXTkRrrSk74MZCi3cicjGctEpnIvM5nLgzzKkzzLi7zKQt5kKe/yIZ/yJd/yI7/yJytZy79gIYEEEkgggQQSSCCBBBJIIIEEEkgggQQSSCCBBBJIIIEEEkgggQQSSCCBBBLYNrABOvu3Hl5030sAAAAASUVORK5CYII=",
      "base64",
    );
    // Retried: a change before React hydrates Ajustes (no bottom bar to wait for) is lost.
    await expect(async () => {
      await page.getByLabel("Elegir una foto").setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: png });
      await expect(card.getByRole("button", { name: "Cambiar foto" })).toBeVisible({ timeout: 3000 });
    }).toPass();
    await expect(card.locator("img")).toHaveAttribute("src", /\/api\/files\/users\/.+\.jpg$/);

    // Everyone in the group sees it instead of the initial: in the header and in Grupo › Miembros.
    await page.goto(`${CASA}/grupo?vista=miembros`);
    await expect(header(page).getByRole("button", { name: "Tu perfil y ajustes" }).locator("img")).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: "Andrés" }).locator("img")).toBeVisible();

    await page.goto("/cuenta");
    await card.getByRole("button", { name: "Quitar" }).click();
    await expect(card.getByRole("button", { name: "Poner foto" })).toBeVisible();
    await expect(card.locator("img")).toHaveCount(0);
  });

  test("Ajustes makes a code to open the account on another device", async ({ page, browser }) => {
    await signInAs(page, "lucia@e2e.test");
    await page.goto("/cuenta");
    await page.getByRole("button", { name: "Crear código" }).click();
    await expect(page.getByRole("img", { name: /otro dispositivo/ })).toBeVisible();
    const code = (await page.getByText(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/).textContent())!;

    const laptop = await newSignedOutPage(browser);
    await laptop.goto("/bienvenida");
    await laptop.getByText("Ya uso WeDo en otro dispositivo").click();
    await laptop.getByLabel("Código de acceso").fill(code);
    await laptop.getByRole("button", { name: "Entrar" }).click();
    await expect(laptop).toHaveURL(/\/tareas$/);
    await expect(groupButton(laptop)).toHaveAccessibleName("Volver a tus grupos: Casa");
  });
});
