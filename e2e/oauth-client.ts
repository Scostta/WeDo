import { createHash, randomBytes } from "node:crypto";
import { expect, type APIRequestContext, type Page } from "./test";

// The OAuth dance of the Claude connector, playing the client (as Claude would).
// The client's redirect URI is a made-up https site, caught by the browser.
export const REDIRECT = "https://client.example/callback";

export function pkce() {
  const verifier = randomBytes(32).toString("base64url");
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
}

export async function register(request: APIRequestContext, name = "Cliente de prueba") {
  const res = await request.post("/oauth/register", { data: { client_name: name, redirect_uris: [REDIRECT] } });
  expect(res.status()).toBe(201);
  return (await res.json()).client_id as string;
}

export function authorizeUrl(clientId: string, challenge: string, state: string, redirect = REDIRECT) {
  const q = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirect,
    code_challenge: challenge,
    code_challenge_method: "S256",
    state,
    scope: "tasks",
  });
  return `/oauth/authorize?${q}`;
}

/** Catches the redirect back to the client and returns its query. */
export async function backToClient(page: Page, click: () => Promise<void>) {
  await page.route("https://client.example/**", (route) => route.fulfill({ status: 200, body: "ok" }));
  await click();
  await page.waitForURL(/^https:\/\/client\.example\/callback/);
  return new URL(page.url()).searchParams;
}

export async function token(request: APIRequestContext, form: Record<string, string>) {
  return request.post("/oauth/token", { form });
}

/** Patricia (this page's session) connects a new client: its access and refresh tokens. */
export async function connect(page: Page, request: APIRequestContext, name?: string) {
  const clientId = await register(request, name);
  const { verifier, challenge } = pkce();
  await page.goto(authorizeUrl(clientId, challenge, "st"));
  const code = (await backToClient(page, () => page.getByRole("button", { name: "Permitir" }).click())).get("code")!;
  const res = await token(request, { grant_type: "authorization_code", code, client_id: clientId, redirect_uri: REDIRECT, code_verifier: verifier });
  expect(res.status()).toBe(200);
  const t = await res.json();
  return { clientId, access: t.access_token as string, refresh: t.refresh_token as string };
}
