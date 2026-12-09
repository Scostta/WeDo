import { createHash, randomBytes } from "node:crypto";
import PocketBase from "pocketbase";
import { expect, type Page } from "./test";

/** The local PocketBase as the service account (.env.local is loaded by playwright.config.ts). */
export function serviceClient() {
  const pb = new PocketBase(process.env.NEXT_PUBLIC_PB_URL);
  pb.autoCancellation(false);
  pb.authStore.save(process.env.PB_SERVICE_TOKEN ?? "", null);
  return pb;
}

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** A one-time device code for that person, as Ajustes › «Abrir en otro dispositivo» makes it. */
export async function deviceCode(email: string): Promise<string> {
  const pb = serviceClient();
  const user = await pb.collection("users").getFirstListItem(pb.filter("email = {:email}", { email }), { fields: "id" });
  const code = Array.from(randomBytes(8), (b, i) => (i === 4 ? "-" : "") + ALPHABET[b % ALPHABET.length]).join("");
  await pb
    .collection("device_links")
    .create({ user: user.id, code_hash: createHash("sha256").update(code).digest("hex") });
  return code;
}

/** Signs in as a seed person through the device link page (there is no email login any more). */
export async function signInAs(page: Page, email: string) {
  const code = await deviceCode(email);
  await page.goto(`/dispositivo/${code}`);
  await page.getByRole("button", { name: /^Entrar/ }).click();
  await expect(page).toHaveURL(/\/tareas$/);
}

export const header = (page: Page) => page.getByRole("banner");

/** Our form errors (Next's route announcer is also role="alert", so match ours by tag). */
export const formError = (page: Page) => page.locator("p[role=alert]");

/** «‹ [icono] Casa» in the header: back to the list of groups. */
export function groupButton(page: Page) {
  return header(page).getByRole("link", { name: /^Volver a tus grupos/ });
}

/** The e2e copy of «Casa» (fixed id, see pb/seed.mjs): its screens are /<id>/tareas… */
export const CASA = "/e2exg0000000001";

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
