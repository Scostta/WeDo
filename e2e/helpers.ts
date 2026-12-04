import { expect, type APIRequestContext, type Page } from "@playwright/test";

// Local Mailpit (see docker-compose.yml).
const MAILPIT = "http://127.0.0.1:8026";

type MailpitMessage = { ID: string; Created: string };

/** Waits for the newest login email sent to `to` after `since` and returns its HTML. */
async function waitForEmail(request: APIRequestContext, to: string, since: number): Promise<string> {
  let html = "";
  await expect
    .poll(
      async () => {
        const res = await request.get(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
        const { messages } = (await res.json()) as { messages: MailpitMessage[] };
        const latest = messages.find((m) => Date.parse(m.Created) >= since - 1000);
        if (!latest) return false;
        const message = await (await request.get(`${MAILPIT}/api/v1/message/${latest.ID}`)).json();
        html = message.HTML as string;
        return true;
      },
      { timeout: 15_000, message: `login email for ${to}` },
    )
    .toBe(true);
  return html;
}

/** Asks for a login email and returns its 6-digit code and link. */
export async function requestLogin(page: Page, email: string, { open = true } = {}) {
  const since = Date.now();
  if (open) await page.goto("/login");
  await page.getByLabel("Tu correo").fill(email);
  await page.getByRole("button", { name: "Enviarme el enlace" }).click();
  await expect(page.getByLabel("Código")).toBeVisible();

  const html = await waitForEmail(page.request, email, since);
  const text = html.replace(/<[^>]+>/g, " ");
  const code = text.match(/\b(\d{6})\b/)?.[1];
  const href = html.match(/href="([^"]*\/auth\/confirm[^"]*)"/)?.[1]?.replaceAll("&amp;", "&");
  if (!code || !href) throw new Error("Login email without code or link");
  // The email links to the dev server (PocketBase's app URL); the tests run on their own port.
  const url = new URL(href);
  return { code, link: url.pathname + url.search };
}

/** Full sign-in with the 6-digit code (the path an installed iOS PWA uses). */
export async function signInWithCode(page: Page, email: string) {
  const { code } = await requestLogin(page, email);
  await page.getByLabel("Código").fill(code);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

export const header = (page: Page) => page.getByRole("banner");

/** Our form errors (Next's route announcer is also role="alert", so match ours by tag). */
export const formError = (page: Page) => page.locator("p[role=alert]");

export function groupButton(page: Page) {
  return header(page).getByRole("button", { name: /^Cambiar de grupo/ });
}

/**
 * Taps a tab in the bottom bar and waits until it's the one on screen. Visited
 * tabs stay mounted (hidden), so without this a locator can grab the old tab's
 * header for a moment.
 */
export async function goToTab(page: Page, label: "Tareas" | "Timeline" | "Resumen" | "Grupo") {
  await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: label }).click();
  await expect(page).toHaveURL(new RegExp(`/${label.toLowerCase()}$`));
  await expect(page.getByRole("heading", { level: 1, name: label, exact: true })).toBeVisible();
}
