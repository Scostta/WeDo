import { createHash, randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, newSignedOutPage, test, type APIRequestContext, type Page } from "./test";
import { deviceCode } from "./helpers";

// The OAuth dance of the Claude connector, playing the client (as Claude would).
// The client's redirect URI is a made-up https site, caught by the browser.
const REDIRECT = "https://client.example/callback";

function pkce() {
  const verifier = randomBytes(32).toString("base64url");
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
}

async function register(request: APIRequestContext) {
  const res = await request.post("/oauth/register", { data: { client_name: "Cliente de prueba", redirect_uris: [REDIRECT] } });
  expect(res.status()).toBe(201);
  return (await res.json()).client_id as string;
}

function authorizeUrl(clientId: string, challenge: string, state: string, redirect = REDIRECT) {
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
async function backToClient(page: Page, click: () => Promise<void>) {
  await page.route("https://client.example/**", (route) => route.fulfill({ status: 200, body: "ok" }));
  await click();
  await page.waitForURL(/^https:\/\/client\.example\/callback/);
  return new URL(page.url()).searchParams;
}

async function token(request: APIRequestContext, form: Record<string, string>) {
  return request.post("/oauth/token", { form });
}

test("discovery documents", async ({ request }) => {
  const resource = await (await request.get("/.well-known/oauth-protected-resource/api/mcp")).json();
  expect(resource.resource).toMatch(/\/api\/mcp$/);
  const server = await (await request.get("/.well-known/oauth-authorization-server")).json();
  expect(server).toMatchObject({
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    client_id_metadata_document_supported: true,
  });
  expect(resource.authorization_servers).toEqual([server.issuer]);
});

test("register, consent, code for tokens, refresh with rotation, revoke", async ({ page, request }) => {
  const clientId = await register(request);
  const { verifier, challenge } = pkce();

  // Patricia (signed in) sees what the app may do, and allows it.
  await page.goto(authorizeUrl(clientId, challenge, "abc123"));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Cliente de prueba quiere acceder a tu cuenta de WeDo");
  await expect(page.getByText("Como Patricia · Casa")).toBeVisible();
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
  const back = await backToClient(page, () => page.getByRole("button", { name: "Permitir" }).click());
  expect(back.get("state")).toBe("abc123");
  expect(back.get("iss")).toMatch(/^http/);
  const code = back.get("code")!;
  expect(code).toMatch(/^wdac_/);

  // The code for tokens (once; with the right verifier).
  const res = await token(request, { grant_type: "authorization_code", code, client_id: clientId, redirect_uri: REDIRECT, code_verifier: verifier });
  expect(res.status()).toBe(200);
  expect(res.headers()["cache-control"]).toContain("no-store");
  const tokens = await res.json();
  expect(tokens).toMatchObject({ token_type: "Bearer", expires_in: 3600, scope: "tasks" });
  expect(tokens.access_token).toMatch(/^wdat_/);
  expect(tokens.refresh_token).toMatch(/^wdrt_/);
  const again = await token(request, { grant_type: "authorization_code", code, client_id: clientId, redirect_uri: REDIRECT, code_verifier: verifier });
  expect(again.status()).toBe(400);
  expect((await again.json()).error).toBe("invalid_grant");

  // Refreshing rotates: the old refresh token is dead.
  const refreshed = await token(request, { grant_type: "refresh_token", refresh_token: tokens.refresh_token, client_id: clientId });
  expect(refreshed.status()).toBe(200);
  const next = await refreshed.json();
  expect(next.access_token).not.toBe(tokens.access_token);
  expect(next.refresh_token).not.toBe(tokens.refresh_token);
  const stale = await token(request, { grant_type: "refresh_token", refresh_token: tokens.refresh_token, client_id: clientId });
  expect((await stale.json()).error).toBe("invalid_grant");

  // Revoking ends the connection.
  expect((await request.post("/oauth/revoke", { form: { token: next.access_token } })).status()).toBe(200);
  const revoked = await token(request, { grant_type: "refresh_token", refresh_token: next.refresh_token, client_id: clientId });
  expect((await revoked.json()).error).toBe("invalid_grant");
});

test("a wrong PKCE verifier, another redirect URI or «Cancelar» get nothing", async ({ page, request }) => {
  const clientId = await register(request);

  const first = pkce();
  await page.goto(authorizeUrl(clientId, first.challenge, "s1"));
  const code = (await backToClient(page, () => page.getByRole("button", { name: "Permitir" }).click())).get("code")!;
  const wrong = await token(request, {
    grant_type: "authorization_code",
    code,
    client_id: clientId,
    redirect_uri: REDIRECT,
    code_verifier: pkce().verifier,
  });
  expect((await wrong.json()).error).toBe("invalid_grant");

  // «Cancelar»: back with access_denied.
  const second = pkce();
  await page.goto(authorizeUrl(clientId, second.challenge, "s2"));
  const denied = await backToClient(page, () => page.getByRole("button", { name: "Cancelar" }).click());
  expect(denied.get("error")).toBe("access_denied");
  expect(denied.get("state")).toBe("s2");
  expect(denied.get("code")).toBeNull();
});

test("an unknown client or redirect URI: an error here, never a redirect", async ({ page, request }) => {
  const clientId = await register(request);
  const { challenge } = pkce();
  await page.goto(authorizeUrl(clientId, challenge, "x", "https://evil.example/steal"));
  await expect(page).toHaveURL(/\/oauth\/authorize\?/);
  await expect(page.locator("p[role=alert]")).toHaveText("La dirección de vuelta no es de esta aplicación.");
  await page.goto(authorizeUrl("dcr_unknownclient0000000000000", challenge, "x"));
  await expect(page.locator("p[role=alert]")).toContainText("no está registrada");

  // A good client without PKCE: told so at its redirect URI.
  const q = new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: REDIRECT, state: "p" });
  const back = await backToClient(page, () => page.goto(`/oauth/authorize?${q}`).then(() => undefined));
  expect(back.get("error")).toBe("invalid_request");
});

test("without a session in that browser: sign in with a device code, then consent", async ({ browser, request }) => {
  const clientId = await register(request);
  const { challenge } = pkce();
  const page = await newSignedOutPage(browser);
  await page.goto(authorizeUrl(clientId, challenge, "fresh"));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Conectar Cliente de prueba con WeDo");
  await page.getByLabel("Código de acceso").fill(await deviceCode("lucia@e2e.test"));
  await page.getByRole("button", { name: "Entrar y seguir" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Cliente de prueba quiere acceder a tu cuenta de WeDo");
  await expect(page.getByText("Como Lucía · Casa")).toBeVisible();
  await expect(page).toHaveURL(/\/oauth\/authorize\?.*state=fresh/);
});
