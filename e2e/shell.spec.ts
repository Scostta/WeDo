import { expect, test } from "@playwright/test";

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

test("bottom bar has 5 slots and every tab navigates", async ({ page }) => {
  await page.goto("/tareas");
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
    await page.goto(tab.path);

    const header = page.getByRole("banner");
    await expect(header.getByRole("button", { name: "Cambiar de grupo. Grupo actual: Casa" })).toBeVisible();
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
