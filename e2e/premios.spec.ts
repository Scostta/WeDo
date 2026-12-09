import { expect, newSignedOutPage, test, type Page } from "./test";
import { serviceClient } from "./helpers";

// A group of its own (not «Casa»): these tests spend points and redeem, and
// the «Casa» tests that count points run at the same time.
test.use({ storageState: { cookies: [], origins: [] } });

const bell = (page: Page) => page.getByRole("banner").getByRole("button", { name: /^Avisos/ });
const inbox = (page: Page) => page.getByRole("dialog", { name: "Avisos" });
const balanceCard = (page: Page) => page.getByRole("region", { name: "Tus puntos" });
const rewardCard = (page: Page, title: string) =>
  page.getByRole("list", { name: "Premios" }).getByRole("listitem").filter({ hasText: title });

test("propose a reward, redeem it, get it delivered from the bell", async ({ page, browser }) => {
  test.slow(); // Two people, several screens.
  const name = `Premios ${Date.now()}`;

  // Nuria creates the group with Óscar in it; Óscar opens the link.
  await page.goto("/grupos/nuevo");
  await page.getByLabel("Nombre del grupo").fill(name);
  await page.getByLabel("Tu nombre", { exact: true }).fill("Nuria");
  await page.getByLabel("Participante 1", { exact: true }).fill("Óscar");
  await page.getByRole("button", { name: "Crear grupo de 2" }).click();
  const share = page.getByRole("region", { name: "Invita a los demás" });
  const text = (await share.locator("p", { hasText: "/unirse/" }).textContent())!;
  const link = text.slice(text.indexOf("/unirse/"));
  const oscar = await newSignedOutPage(browser);
  await oscar.goto(link);
  await oscar.getByRole("button", { name: "Soy Óscar" }).click();
  await expect(oscar).toHaveURL(/\/tareas$/);

  // 20 points for Nuria, as if she had done her tasks.
  const pb = serviceClient();
  const group = await pb.collection("groups").getFirstListItem(pb.filter("name = {:name}", { name }));
  const nuria = await pb
    .collection("group_members")
    .getFirstListItem(pb.filter("group = {:g} && display_name = 'Nuria'", { g: group.id }));
  await pb.collection("point_events").create({ group: group.id, user: nuria.user, delta: 20, reason: "adjust" });

  // Grupo opens on Premios.
  await page.goto(`/${group.id}/grupo`);
  await expect(balanceCard(page)).toContainText("20 puntos");
  await expect(page.getByRole("banner").getByRole("link", { name: `Tus puntos en ${name}: 20` })).toBeVisible();

  // Propose «Pizza» for 10 points with the slider.
  await page.getByRole("button", { name: "Proponer premio" }).click();
  const editor = page.getByRole("dialog", { name: "Proponer premio" });
  await editor.getByLabel("QUÉ ES").fill("Pizza");
  const price = editor.getByRole("slider", { name: "PRECIO" });
  await expect(price).toHaveAttribute("aria-valuetext", "15 puntos");
  await price.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(price).toHaveAttribute("aria-valuetext", "10 puntos");
  await expect(editor).toContainText("≈ 3 tareas grandes");
  await editor.getByRole("button", { name: "Proponer" }).click();
  await expect(editor).toBeHidden();
  await expect(rewardCard(page, "Pizza")).toContainText("Para todos · se puede repetir");
  await expect(rewardCard(page, "Pizza")).toContainText("Ya lo puedes canjear");

  // Óscar didn't propose it and isn't an admin: he can't change its price.
  await oscar.goto(`/${group.id}/grupo`);
  await expect(rewardCard(oscar, "Pizza")).toContainText("Te faltan 10");
  await expect(rewardCard(oscar, "Pizza").getByRole("button", { name: "Canjear «Pizza»" })).toHaveCount(0);
  await oscar.getByRole("button", { name: "Editar «Pizza»" }).click();
  const his = oscar.getByRole("dialog", { name: "Editar premio" });
  await expect(his.getByRole("slider", { name: "PRECIO" })).toBeDisabled();
  await expect(his).toContainText("Solo quien lo propuso o un admin cambia el precio.");
  await oscar.keyboard.press("Escape");

  // Nuria redeems it.
  await page.getByRole("button", { name: "Canjear «Pizza»" }).click();
  const confirm = page.getByRole("dialog", { name: "Pizza" });
  await expect(confirm).toContainText("Tienes20");
  await expect(confirm).toContainText("Te quedan10");
  await confirm.getByRole("button", { name: "Canjear" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Canjeado: Pizza" })).toBeVisible();
  await expect(balanceCard(page)).toContainText("10 puntos");
  const toDeliver = page.getByRole("region", { name: "POR ENTREGAR" });
  await expect(toDeliver).toContainText("Tú canjeaste Pizza");
  await expect(toDeliver.getByRole("button", { name: "Cancelar el canje de «Pizza»" })).toBeVisible();

  // Óscar is told and gives it to her from the bell.
  await oscar.goto(`/${group.id}/tareas`);
  await expect(bell(oscar)).toHaveAccessibleName(/^Avisos, \d+ sin leer$/, { timeout: 10_000 });
  await bell(oscar).click();
  const item = inbox(oscar).getByRole("listitem").filter({ hasText: "Nuria ha canjeado Pizza" });
  await expect(item).toContainText("10 puntos");
  await item.getByRole("button", { name: "Ya se lo he dado" }).click();
  await expect(item).toContainText("Entregado");

  // Nobody's waiting any more, and Nuria is told.
  await page.reload();
  await expect(page.getByRole("region", { name: "POR ENTREGAR" })).toHaveCount(0);
  await bell(page).click();
  await expect(inbox(page).getByRole("listitem").filter({ hasText: "Óscar te ha dado Pizza" })).toBeVisible();
  await page.keyboard.press("Escape");

  // Resumen: only her points this week (an adjustment isn't a task) and what's next.
  await page.goto(`/${group.id}/resumen`);
  const card = page.getByRole("link", { name: /puntos esta semana/ });
  await expect(card).toContainText("0 puntos esta semana");
  await expect(card).toContainText("Ya puedes canjear un premio");
});

test("cancelling a redemption gives the points back", async ({ page }) => {
  const name = `Cancelar ${Date.now()}`;
  await page.goto("/grupos/nuevo");
  await page.getByLabel("Nombre del grupo").fill(name);
  await page.getByLabel("Tu nombre", { exact: true }).fill("Pau");
  await page.getByRole("button", { name: "Crear grupo" }).click();
  await expect(page.getByRole("link", { name: "Ir al grupo" })).toBeVisible();
  const pb = serviceClient();
  const group = await pb.collection("groups").getFirstListItem(pb.filter("name = {:name}", { name }));
  const [me] = await pb.collection("group_members").getFullList({ filter: pb.filter("group = {:g}", { g: group.id }) });
  await pb.collection("point_events").create({ group: group.id, user: me!.user, delta: 5, reason: "adjust" });
  await pb.collection("rewards").create({ group: group.id, title: "Helado", cost: 5, color: "pink", created_by: me!.user, repeatable: false });

  await page.goto(`/${group.id}/grupo`);
  await page.getByRole("button", { name: "Canjear «Helado»" }).click();
  await page.getByRole("dialog", { name: "Helado" }).getByRole("button", { name: "Canjear" }).click();
  await expect(balanceCard(page)).toContainText("0 puntos");
  // One-time: it leaves the list while it's redeemed.
  await expect(rewardCard(page, "Helado")).toHaveCount(0);

  await page.getByRole("button", { name: "Cancelar el canje de «Helado»" }).click();
  await expect(balanceCard(page)).toContainText("5 puntos");
  await expect(rewardCard(page, "Helado")).toContainText("Ya lo puedes canjear");
});

test("confirming tasks first: only admins switch it; someone else confirms from the bell", async ({ page, browser }) => {
  test.slow();
  const name = `Confirmar ${Date.now()}`;
  const title = "Limpiar los cristales";

  // Irene (admin) and Jon.
  await page.goto("/grupos/nuevo");
  await page.getByLabel("Nombre del grupo").fill(name);
  await page.getByLabel("Tu nombre", { exact: true }).fill("Irene");
  await page.getByLabel("Participante 1", { exact: true }).fill("Jon");
  await page.getByRole("button", { name: "Crear grupo de 2" }).click();
  const share = page.getByRole("region", { name: "Invita a los demás" });
  const text = (await share.locator("p", { hasText: "/unirse/" }).textContent())!;
  const jon = await newSignedOutPage(browser);
  await jon.goto(text.slice(text.indexOf("/unirse/")));
  await jon.getByRole("button", { name: "Soy Jon" }).click();
  await expect(jon).toHaveURL(/\/tareas$/);

  const pb = serviceClient();
  const group = await pb.collection("groups").getFirstListItem(pb.filter("name = {:name}", { name }));
  const irene = await pb
    .collection("group_members")
    .getFirstListItem(pb.filter("group = {:g} && display_name = 'Irene'", { g: group.id }));
  await pb.collection("tasks").create({
    group: group.id,
    title,
    assignee: irene.user,
    created_by: irene.user,
    points: 3,
    remind_minutes: -1,
  });

  // Jon isn't an admin: he can't switch it.
  await jon.goto(`/${group.id}/grupo`);
  const his = jon.getByRole("switch", { name: "Confirmar tareas antes de dar puntos" });
  await expect(his).toBeDisabled();
  await expect(jon.getByRole("region", { name: "Confirmación de tareas" })).toContainText("Solo un admin puede cambiarlo.");

  await page.goto(`/${group.id}/grupo`);
  const mine = page.getByRole("switch", { name: "Confirmar tareas antes de dar puntos" });
  await mine.click();
  await expect(mine).toHaveAttribute("aria-checked", "true");

  // Irene completes her task: the points wait for someone else.
  await page.goto(`/${group.id}/tareas`);
  await page.getByRole("button", { name: `Marcar «${title}» como hecha` }).click();
  await expect(page.getByRole("status").filter({ hasText: "+3 para ti cuando alguien lo confirme" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("banner").getByRole("link", { name: `Tus puntos en ${name}: 0` })).toBeVisible();

  // Jon confirms from the bell.
  await jon.goto(`/${group.id}/tareas`);
  await expect(bell(jon)).toHaveAccessibleName(/^Avisos, \d+ sin leer$/, { timeout: 10_000 });
  await bell(jon).click();
  const item = inbox(jon).getByRole("listitem").filter({ hasText: `Irene ha completado ${title}` });
  await expect(item).toContainText("3 puntos por confirmar");
  await item.getByRole("button", { name: "Confirmar" }).click();
  await expect(item).toContainText("Confirmado");

  await page.reload();
  await expect(page.getByRole("banner").getByRole("link", { name: `Tus puntos en ${name}: 3` })).toBeVisible();
});

test("completing my last pending task celebrates it; the card folds into «hechas»", async ({ page }) => {
  const name = `Celebrar ${Date.now()}`;
  const title = "Regar el cactus";
  await page.goto("/grupos/nuevo");
  await page.getByLabel("Nombre del grupo").fill(name);
  await page.getByLabel("Tu nombre", { exact: true }).fill("Teo");
  await page.getByRole("button", { name: "Crear grupo" }).click();
  await expect(page.getByRole("link", { name: "Ir al grupo" })).toBeVisible();
  const pb = serviceClient();
  const group = await pb.collection("groups").getFirstListItem(pb.filter("name = {:name}", { name }));
  const [me] = await pb.collection("group_members").getFullList({ filter: pb.filter("group = {:g}", { g: group.id }) });
  await pb.collection("tasks").create({ group: group.id, title, assignee: me!.user, created_by: me!.user, remind_minutes: -1 });

  await page.goto(`/${group.id}/tareas`);
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
  await page.getByRole("button", { name: `Marcar «${title}» como hecha` }).click();
  await expect(page.getByRole("status").filter({ hasText: "¡Has terminado todas tus tareas! +1 para ti" })).toBeVisible();
  // While it celebrates it stays in its place, ticked; then it folds into «1 hecha».
  await expect(page.getByRole("button", { name: `Marcar «${title}» como pendiente` })).toBeVisible();
  await expect(page.getByRole("button", { name: "1 hecha" })).toBeVisible({ timeout: 3000 });
  await expect(page.getByRole("link", { name: `Abrir «${title}»` })).toHaveCount(0);
});
