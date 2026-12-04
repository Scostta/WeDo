import { test as setup, expect } from "@playwright/test";
import { groupButton, signInWithCode } from "./helpers";

export const PATRICIA = "playwright/.auth/patricia.json";

// Signs in once as Patricia (seed admin of "Casa") and stores the session.
setup("sign in as Patricia", async ({ page }) => {
  await signInWithCode(page, "patricia@wedo.test");
  await expect(page).toHaveURL(/\/tareas$/);
  await expect(groupButton(page)).toHaveAccessibleName("Cambiar de grupo. Grupo actual: Casa");
  await page.context().storageState({ path: PATRICIA });
});
