import { fromPbDate } from "@/lib/pb/convert";
import { createServiceClient } from "@/lib/pb/server";
import {
  ACCESS_PREFIX,
  CIMD_MAX_BYTES,
  CODE_PREFIX,
  isCimdClientId,
  isCodeChallenge,
  newSecret,
  parseCimdDocument,
  pkceMatches,
  redirectMatches,
  REFRESH_PREFIX,
  SCOPE,
  sha256Hex,
  type OAuthClient,
} from "./core";

/** The MCP endpoint (the protected resource) and the OAuth endpoints, on this app's origin. */
export function oauthUrls(origin: string) {
  return {
    issuer: origin,
    resource: `${origin}/api/mcp`,
    resourceMetadata: `${origin}/.well-known/oauth-protected-resource`,
    authorize: `${origin}/oauth/authorize`,
    token: `${origin}/oauth/token`,
    register: `${origin}/oauth/register`,
    revoke: `${origin}/oauth/revoke`,
  };
}

/** RFC 9728: where the MCP endpoint's authorization server is. */
export function protectedResourceMetadata(origin: string) {
  const u = oauthUrls(origin);
  return {
    resource: u.resource,
    authorization_servers: [u.issuer],
    scopes_supported: [SCOPE],
    bearer_methods_supported: ["header"],
    resource_name: "WeDo",
  };
}

/** RFC 8414: what this authorization server supports. */
export function authorizationServerMetadata(origin: string) {
  const u = oauthUrls(origin);
  return {
    issuer: u.issuer,
    authorization_endpoint: u.authorize,
    token_endpoint: u.token,
    registration_endpoint: u.register,
    revocation_endpoint: u.revoke,
    scopes_supported: [SCOPE],
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    revocation_endpoint_auth_methods_supported: ["none"],
    client_id_metadata_document_supported: true,
    authorization_response_iss_parameter_supported: true,
  };
}

// --- Clients ---

const cimdCache = new Map<string, { client: OAuthClient; until: number }>();

/** Reads a Client ID Metadata Document (Claude's only: see isCimdClientId). 5 s, 10 KB, no redirects. */
async function fetchCimd(clientId: string): Promise<OAuthClient | null> {
  const cached = cimdCache.get(clientId);
  if (cached && cached.until > Date.now()) return cached.client;
  try {
    const res = await fetch(clientId, {
      redirect: "error",
      signal: AbortSignal.timeout(5000),
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const length = Number(res.headers.get("content-length") ?? 0);
    if (length > CIMD_MAX_BYTES) return null;
    const client = parseCimdDocument(clientId, await res.text());
    if (client) cimdCache.set(clientId, { client, until: Date.now() + 10 * 60_000 });
    return client;
  } catch {
    return null;
  }
}

/** A client: its metadata document (an https URL of Claude's) or a dynamic registration. */
export async function findClient(clientId: unknown): Promise<OAuthClient | null> {
  if (typeof clientId !== "string" || !clientId || clientId.length > 500) return null;
  if (isCimdClientId(clientId)) return fetchCimd(clientId);
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(clientId)) return null;
  const service = createServiceClient();
  const [row] = await service
    .collection("oauth_clients")
    .getFullList<{ client_id: string; client_name: string; redirect_uris: string[] }>({
      filter: service.filter("client_id = {:id}", { id: clientId }),
    });
  return row ? { clientId: row.client_id, name: row.client_name || "Cliente MCP", redirectUris: row.redirect_uris } : null;
}

/** Stores a dynamically registered client. */
export async function registerClient(name: string, redirectUris: string[]): Promise<OAuthClient> {
  const clientId = `dcr_${newSecret("").slice(0, 32)}`;
  await createServiceClient()
    .collection("oauth_clients")
    .create({ client_id: clientId, client_name: name, redirect_uris: redirectUris });
  return { clientId, name, redirectUris };
}

// --- Authorization requests ---

export type AuthorizeRequest = {
  client: OAuthClient;
  redirectUri: string;
  state: string;
  codeChallenge: string;
  scope: string;
  resource: string;
};

export type AuthorizeCheck =
  | { ok: true; request: AuthorizeRequest }
  /** Client or redirect URI can't be trusted: show the error, never redirect. */
  | { ok: false; fatal: string }
  /** Anything else: tell the client, at its (checked) redirect URI. */
  | { ok: false; redirectTo: string };

type Params = Record<string, string | string[] | undefined>;
const one = (p: Params, key: string) => (typeof p[key] === "string" ? (p[key] as string) : "");

/** Appends OAuth response parameters (and `iss`, RFC 9207) to a redirect URI. */
export function withParams(redirectUri: string, params: Record<string, string>, origin: string): string {
  const url = new URL(redirectUri);
  for (const [k, v] of Object.entries(params)) if (v) url.searchParams.set(k, v);
  url.searchParams.set("iss", oauthUrls(origin).issuer);
  return url.href;
}

/** Checks /oauth/authorize's parameters: first who's asking and where to go back; then the rest. */
export async function checkAuthorize(params: Params, origin: string): Promise<AuthorizeCheck> {
  const client = await findClient(one(params, "client_id"));
  if (!client) return { ok: false, fatal: "Esta aplicación no está registrada en WeDo, o no se ha podido comprobar." };
  const redirectUri = one(params, "redirect_uri") || (client.redirectUris.length === 1 ? client.redirectUris[0]! : "");
  if (!redirectMatches(client.redirectUris, redirectUri)) {
    return { ok: false, fatal: "La dirección de vuelta no es de esta aplicación." };
  }

  const state = one(params, "state");
  const fail = (error: string, description: string) => ({
    ok: false as const,
    redirectTo: withParams(redirectUri, { error, error_description: description, state }, origin),
  });
  if (one(params, "response_type") !== "code") return fail("unsupported_response_type", "Only response_type=code.");
  if (one(params, "code_challenge_method") !== "S256" || !isCodeChallenge(one(params, "code_challenge"))) {
    return fail("invalid_request", "PKCE with code_challenge_method=S256 is required.");
  }
  const resource = one(params, "resource");
  if (resource && resource.replace(/\/$/, "") !== oauthUrls(origin).resource) {
    return fail("invalid_target", "Unknown resource.");
  }
  return {
    ok: true,
    request: { client, redirectUri, state, codeChallenge: one(params, "code_challenge"), scope: SCOPE, resource },
  };
}

/** «Permitir»: an authorization code for this person (5 minutes, one use). */
export async function issueCode(request: AuthorizeRequest, userId: string): Promise<string> {
  const code = newSecret(CODE_PREFIX);
  await createServiceClient().collection("oauth_codes").create({
    code_hash: sha256Hex(code),
    user: userId,
    client_id: request.client.clientId,
    client_name: request.client.name,
    redirect_uri: request.redirectUri,
    code_challenge: request.codeChallenge,
    scope: request.scope,
    resource: request.resource,
  });
  return code;
}

// --- Tokens ---

export type TokenResponse = {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  refresh_token: string;
  scope: string;
};

export class OAuthError extends Error {
  constructor(
    readonly error: string,
    readonly description: string,
    readonly status = 400,
  ) {
    super(description);
  }
}

const status = (e: unknown) => (e as { status?: number }).status ?? 0;

/** grant_type=authorization_code: the code once, for the same client and redirect URI, with the right PKCE verifier. */
export async function exchangeCode(input: {
  code: string;
  clientId: string;
  redirectUri: string;
  codeVerifier: string;
}): Promise<TokenResponse> {
  const service = createServiceClient();
  let used: { user: string; clientId: string; clientName: string; redirectUri: string; codeChallenge: string; scope: string };
  try {
    used = await service.send("/api/wedo/oauth/code", { method: "POST", body: { codeHash: sha256Hex(input.code) } });
  } catch (error) {
    if (status(error) === 404 || status(error) === 400) throw new OAuthError("invalid_grant", "The code is unknown, used or expired.");
    throw error;
  }
  if (used.clientId !== input.clientId) throw new OAuthError("invalid_grant", "The code was issued to another client.");
  if (used.redirectUri !== input.redirectUri) throw new OAuthError("invalid_grant", "redirect_uri doesn't match.");
  if (!pkceMatches(input.codeVerifier, used.codeChallenge)) throw new OAuthError("invalid_grant", "PKCE verification failed.");

  const access = newSecret(ACCESS_PREFIX);
  const refresh = newSecret(REFRESH_PREFIX);
  const { expiresIn } = await service.send<{ expiresIn: number }>("/api/wedo/oauth/grant", {
    method: "POST",
    body: {
      user: used.user,
      clientId: used.clientId,
      clientName: used.clientName,
      scope: used.scope,
      accessHash: sha256Hex(access),
      refreshHash: sha256Hex(refresh),
    },
  });
  return { access_token: access, token_type: "Bearer", expires_in: expiresIn, refresh_token: refresh, scope: used.scope };
}

/** grant_type=refresh_token: both tokens rotate; the old refresh token stops working at once. */
export async function refreshTokens(input: { refreshToken: string; clientId: string }): Promise<TokenResponse> {
  const service = createServiceClient();
  const access = newSecret(ACCESS_PREFIX);
  const refresh = newSecret(REFRESH_PREFIX);
  let rotated: { id: string; clientId: string; scope: string; expiresIn: number };
  try {
    rotated = await service.send("/api/wedo/oauth/refresh", {
      method: "POST",
      body: { refreshHash: sha256Hex(input.refreshToken), accessHash: sha256Hex(access), newRefreshHash: sha256Hex(refresh) },
    });
  } catch (error) {
    if (status(error) === 404 || status(error) === 400) throw new OAuthError("invalid_grant", "The refresh token is unknown, revoked or expired.");
    throw error;
  }
  if (input.clientId && rotated.clientId !== input.clientId) {
    // Someone else's refresh token: the connection is not to be trusted any more.
    await service.collection("oauth_tokens").update(rotated.id, { revoked_at: new Date().toISOString() });
    throw new OAuthError("invalid_grant", "The refresh token was issued to another client.");
  }
  return { access_token: access, token_type: "Bearer", expires_in: rotated.expiresIn, refresh_token: refresh, scope: rotated.scope };
}

/** RFC 7009: revokes the connection an access or refresh token belongs to (silently if unknown). */
export async function revokeToken(token: string): Promise<void> {
  if (!token) return;
  const service = createServiceClient();
  const h = sha256Hex(token);
  const rows = await service.collection("oauth_tokens").getFullList<{ id: string }>({
    filter: service.filter("(access_hash = {:h} || refresh_hash = {:h}) && revoked_at = ''", { h }),
    fields: "id",
  });
  for (const r of rows) await service.collection("oauth_tokens").update(r.id, { revoked_at: new Date().toISOString() });
}

export type AccessGrant = { userId: string; grantId: string; scope: string };

/** The person behind a Bearer access token, if it's valid (not expired by PocketBase's clock, not revoked). */
export async function verifyAccessToken(token: string | null | undefined): Promise<AccessGrant | null> {
  if (!token || !token.startsWith(ACCESS_PREFIX)) return null;
  const service = createServiceClient();
  const found = await service
    .collection("oauth_tokens")
    .getList<{ id: string; user: string; scope: string; last_used_at: string }>(1, 1, {
      filter: service.filter("access_hash = {:h} && revoked_at = '' && access_expires_at > @now", { h: sha256Hex(token) }),
      fields: "id,user,scope,last_used_at",
    });
  const row = found.items[0];
  if (!row) return null;
  // «Último uso» in Ajustes › Conexiones: written at most every 10 minutes.
  const last = Date.parse(fromPbDate(row.last_used_at) ?? "") || 0;
  if (Date.now() - last > 10 * 60_000) {
    await service
      .collection("oauth_tokens")
      .update(row.id, { last_used_at: new Date().toISOString() })
      .catch((error) => console.error("oauth last_used_at", error));
  }
  return { userId: row.user, grantId: row.id, scope: row.scope };
}

export type Connection = { id: string; name: string; connectedAt: string; lastUsedAt: string | null };

/** The apps connected to this person's account (live grants: not revoked, refresh not expired). */
export async function listConnections(userId: string): Promise<Connection[]> {
  const service = createServiceClient();
  const rows = await service
    .collection("oauth_tokens")
    .getFullList<{ id: string; client_name: string; created: string; last_used_at: string }>({
      filter: service.filter("user = {:u} && revoked_at = '' && refresh_expires_at > @now", { u: userId }),
      sort: "-created",
      fields: "id,client_name,created,last_used_at",
    });
  return rows.map((r) => ({
    id: r.id,
    name: r.client_name || "Una app",
    connectedAt: fromPbDate(r.created)!,
    lastUsedAt: fromPbDate(r.last_used_at),
  }));
}

/** Disconnects one of my apps: its tokens stop working at once. */
export async function revokeConnection(userId: string, grantId: string): Promise<boolean> {
  const service = createServiceClient();
  const rows = await service.collection("oauth_tokens").getFullList<{ id: string }>({
    filter: service.filter("id = {:id} && user = {:u} && revoked_at = ''", { id: grantId, u: userId }),
    fields: "id",
  });
  for (const r of rows) await service.collection("oauth_tokens").update(r.id, { revoked_at: new Date().toISOString() });
  return rows.length > 0;
}
