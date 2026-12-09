/**
 * OAuth for the Claude connector (1797000000_oauth.js and the routes in
 * pb_hooks): closed to the API, codes used once and expiring, tokens issued
 * and rotated with PocketBase's clock. Against the local PocketBase, with its
 * own data, deleted at the end.
 */
import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import PocketBase from "pocketbase";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const URL = process.env.NEXT_PUBLIC_PB_URL!;
const service = new PocketBase(URL);
service.autoCancellation(false);
service.authStore.save(process.env.PB_SERVICE_TOKEN!, null);

const run = randomBytes(3).toString("hex");
const users: string[] = [];
let me = "";
let mine: PocketBase;

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const secret = () => randomBytes(24).toString("base64url");
const challenge = () => randomBytes(32).toString("base64url").slice(0, 43);
const post = <T = Record<string, unknown>>(path: string, body: unknown, client = service) =>
  client.send<T>(path, { method: "POST", body });
const status = (p: Promise<unknown>) =>
  p.then(
    () => 200,
    (e: { status?: number }) => e.status ?? 0,
  );
const past = () => new Date(Date.now() - 60_000).toISOString();

async function person(name: string) {
  const password = secret();
  const user = await service.collection("users").create({ email: `${name}-${run}@oauth.test`, password, passwordConfirm: password });
  users.push(user.id);
  return user.id;
}

async function newCode(user = me, fields: Record<string, unknown> = {}) {
  const code = secret();
  await service.collection("oauth_codes").create({
    code_hash: sha(code),
    user,
    client_id: "https://claude.ai/oauth/mcp-oauth-client-metadata",
    client_name: "Claude",
    redirect_uri: "https://claude.ai/api/mcp/auth_callback",
    code_challenge: challenge(),
    scope: "tasks",
    ...fields,
  });
  return code;
}

async function newGrant(user = me) {
  const access = secret();
  const refresh = secret();
  const res = await post<{ id: string; expiresIn: number }>("/api/wedo/oauth/grant", {
    user,
    clientId: "https://claude.ai/oauth/mcp-oauth-client-metadata",
    clientName: "Claude",
    scope: "tasks",
    accessHash: sha(access),
    refreshHash: sha(refresh),
  });
  return { ...res, access, refresh };
}

/** The app's check of an access token: by hash, not revoked, not expired (PocketBase's clock). */
async function validAccess(access: string) {
  const found = await service.collection("oauth_tokens").getList(1, 1, {
    filter: service.filter("access_hash = {:h} && revoked_at = '' && access_expires_at > @now", { h: sha(access) }),
  });
  return found.items[0] ?? null;
}

beforeAll(async () => {
  me = await person("me");
  mine = await service.collection("users").impersonate(me, 3600);
  mine.autoCancellation(false);
});

afterAll(async () => {
  for (const id of users) await service.collection("users").delete(id).catch(() => {});
});

describe("closed to the API", () => {
  it("nobody but the service account reads or writes clients, codes or tokens", async () => {
    await newCode();
    await newGrant();
    for (const c of ["oauth_clients", "oauth_codes", "oauth_tokens"]) {
      for (const client of [mine, new PocketBase(URL)]) {
        expect(await status(client.collection(c).getList(1, 1)), c).not.toBe(200);
        expect(await status(client.collection(c).create({})), c).not.toBe(200);
      }
    }
  });

  it("nor calls the routes", async () => {
    for (const path of ["/api/wedo/oauth/code", "/api/wedo/oauth/grant", "/api/wedo/oauth/refresh"]) {
      expect(await status(post(path, {}, mine)), path).not.toBe(200);
      expect(await status(post(path, {}, new PocketBase(URL))), path).not.toBe(200);
    }
  });
});

describe("authorization codes", () => {
  it("last 5 minutes from now, whatever the app sends", async () => {
    const code = await newCode(me, { expires_at: past(), used_at: new Date().toISOString() });
    const [row] = await service.collection("oauth_codes").getFullList({ filter: `code_hash = "${sha(code)}"` });
    const left = Date.parse(row!.expires_at) - Date.now();
    expect(left).toBeGreaterThan(4 * 60_000);
    expect(left).toBeLessThanOrEqual(5 * 60_000 + 5_000);
    expect(row!.used_at).toBe("");
  });

  it("work once, and give back what they were issued for", async () => {
    const code = await newCode();
    const used = await post("/api/wedo/oauth/code", { codeHash: sha(code) });
    expect(used).toMatchObject({
      user: me,
      clientName: "Claude",
      redirectUri: "https://claude.ai/api/mcp/auth_callback",
      scope: "tasks",
    });
    expect(await status(post("/api/wedo/oauth/code", { codeHash: sha(code) }))).toBe(404);
    expect(await status(post("/api/wedo/oauth/code", { codeHash: sha("nope") }))).toBe(404);
  });

  it("two requests at once: only one gets it", async () => {
    const code = await newCode();
    const results = await Promise.all([1, 2, 3].map(() => status(post("/api/wedo/oauth/code", { codeHash: sha(code) }))));
    expect(results.filter((s) => s === 200)).toHaveLength(1);
  });

  it("an expired code doesn't work", async () => {
    const code = await newCode();
    const [row] = await service.collection("oauth_codes").getFullList({ filter: `code_hash = "${sha(code)}"` });
    await service.collection("oauth_codes").update(row!.id, { expires_at: past() });
    expect(await status(post("/api/wedo/oauth/code", { codeHash: sha(code) }))).toBe(404);
  });

  it("only S256 challenges (43 characters)", async () => {
    expect(await status(newCode(me, { code_challenge: "plain-text-challenge" }))).toBe(400);
  });
});

describe("tokens", () => {
  it("a connection: access for an hour, refresh for 60 days", async () => {
    const { id, access, expiresIn } = await newGrant();
    expect(expiresIn).toBe(3600);
    const row = await service.collection("oauth_tokens").getOne(id);
    expect(Date.parse(row.access_expires_at) - Date.now()).toBeGreaterThan(59 * 60_000);
    expect(Date.parse(row.refresh_expires_at) - Date.now()).toBeGreaterThan(59 * 24 * 3600_000);
    expect((await validAccess(access))?.id).toBe(id);
  });

  it("an expired or revoked access token isn't valid", async () => {
    const a = await newGrant();
    await service.collection("oauth_tokens").update(a.id, { access_expires_at: past() });
    expect(await validAccess(a.access)).toBeNull();
    const b = await newGrant();
    await service.collection("oauth_tokens").update(b.id, { revoked_at: new Date().toISOString() });
    expect(await validAccess(b.access)).toBeNull();
  });

  it("refreshing rotates both tokens: the old ones stop working at once", async () => {
    const { id, access, refresh } = await newGrant();
    const nextAccess = secret();
    const nextRefresh = secret();
    const res = await post("/api/wedo/oauth/refresh", {
      refreshHash: sha(refresh),
      accessHash: sha(nextAccess),
      newRefreshHash: sha(nextRefresh),
    });
    expect(res).toMatchObject({ id, user: me, scope: "tasks", expiresIn: 3600 });
    expect(await validAccess(access)).toBeNull();
    expect((await validAccess(nextAccess))?.id).toBe(id);
    // The old refresh token is gone.
    expect(
      await status(post("/api/wedo/oauth/refresh", { refreshHash: sha(refresh), accessHash: sha(secret()), newRefreshHash: sha(secret()) })),
    ).toBe(404);
  });

  it("can't refresh a revoked or expired connection", async () => {
    const a = await newGrant();
    await service.collection("oauth_tokens").update(a.id, { revoked_at: new Date().toISOString() });
    const b = await newGrant();
    await service.collection("oauth_tokens").update(b.id, { refresh_expires_at: past() });
    for (const g of [a, b]) {
      expect(
        await status(post("/api/wedo/oauth/refresh", { refreshHash: sha(g.refresh), accessHash: sha(secret()), newRefreshHash: sha(secret()) })),
      ).toBe(404);
    }
  });

  it("go with the person: deleting them deletes their codes and connections", async () => {
    const other = await person("gone");
    await newCode(other);
    await newGrant(other);
    await service.collection("users").delete(other);
    for (const c of ["oauth_codes", "oauth_tokens"]) {
      expect(await service.collection(c).getFullList({ filter: `user = "${other}"` }), c).toEqual([]);
    }
  });
});

describe("registered clients (DCR)", () => {
  it("have a unique id and their redirect URIs", async () => {
    const id = `dcr_${randomBytes(12).toString("hex")}`;
    await service.collection("oauth_clients").create({ client_id: id, client_name: "Claude", redirect_uris: ["https://claude.ai/api/mcp/auth_callback"] });
    expect(await status(service.collection("oauth_clients").create({ client_id: id, redirect_uris: [] }))).toBe(400);
    const [row] = await service.collection("oauth_clients").getFullList({ filter: `client_id = "${id}"` });
    expect(row!.redirect_uris).toEqual(["https://claude.ai/api/mcp/auth_callback"]);
    await service.collection("oauth_clients").delete(row!.id);
  });
});
