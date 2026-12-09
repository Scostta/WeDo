import { createHash, randomBytes } from "node:crypto";

/**
 * OAuth 2.1 for the Claude connector: the pure parts (no I/O). WeDo is its
 * own authorization server; clients are public (PKCE S256, no secret).
 */

/** The one permission: see and manage my tasks (the MCP tools decide what exactly). */
export const SCOPE = "tasks";

export const ACCESS_PREFIX = "wdat_";
export const REFRESH_PREFIX = "wdrt_";
export const CODE_PREFIX = "wdac_";

/** A secret for a code or token: 32 random bytes, prefixed so it's recognisable in logs. */
export function newSecret(prefix: string): string {
  return prefix + randomBytes(32).toString("base64url");
}

/** Codes and tokens are only stored as their sha256 (hex). */
export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

const VERIFIER = /^[A-Za-z0-9\-._~]{43,128}$/;
const CHALLENGE = /^[A-Za-z0-9_-]{43}$/;

export function isCodeChallenge(value: unknown): value is string {
  return typeof value === "string" && CHALLENGE.test(value);
}

/** PKCE S256: base64url(sha256(code_verifier)) must be the code_challenge. */
export function pkceMatches(verifier: string, challenge: string): boolean {
  if (!VERIFIER.test(verifier) || !CHALLENGE.test(challenge)) return false;
  return createHash("sha256").update(verifier).digest("base64url") === challenge;
}

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

function parse(uri: string): URL | null {
  try {
    return new URL(uri);
  } catch {
    return null;
  }
}

/**
 * A redirect URI a client may register: https with a host, or http on the
 * loopback (native apps such as Claude Code, RFC 8252). Never a fragment or
 * credentials.
 */
export function isAllowedRedirectUri(uri: unknown): uri is string {
  if (typeof uri !== "string" || uri.length > 500) return false;
  const u = parse(uri);
  if (!u || u.hash || u.username || u.password) return false;
  if (u.protocol === "https:") return Boolean(u.hostname);
  return u.protocol === "http:" && LOOPBACK.has(u.hostname);
}

/**
 * Is `requested` one of the client's redirect URIs? Exact match; on the
 * loopback the port doesn't count (the client picks a free one each time).
 */
export function redirectMatches(registered: string[], requested: string): boolean {
  if (!isAllowedRedirectUri(requested)) return false;
  if (registered.includes(requested)) return true;
  const r = parse(requested)!;
  if (r.protocol !== "http:" || !LOOPBACK.has(r.hostname)) return false;
  return registered.some((uri) => {
    const u = parse(uri);
    return (
      u !== null &&
      u.protocol === "http:" &&
      u.hostname === r.hostname &&
      u.pathname === r.pathname &&
      u.search === r.search
    );
  });
}

// --- Client ID Metadata Documents (the client_id is an https URL) ---

/** Only Claude's own documents are read (WeDo never fetches arbitrary URLs). */
const CIMD_HOSTS = ["claude.ai", "claude.com", "anthropic.com"];

export function isCimdClientId(clientId: string): boolean {
  const u = parse(clientId);
  if (!u || u.protocol !== "https:" || u.username || u.password || u.port || u.hash) return false;
  return CIMD_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`));
}

export type OAuthClient = { clientId: string; name: string; redirectUris: string[] };

export const CIMD_MAX_BYTES = 10_000;

/** A Client ID Metadata Document, checked: its client_id is its own URL, with valid redirect URIs. */
export function parseCimdDocument(clientId: string, body: string): OAuthClient | null {
  if (body.length > CIMD_MAX_BYTES) return null;
  let doc: unknown;
  try {
    doc = JSON.parse(body);
  } catch {
    return null;
  }
  if (!doc || typeof doc !== "object") return null;
  const d = doc as { client_id?: unknown; client_name?: unknown; redirect_uris?: unknown };
  if (d.client_id !== clientId) return null;
  if (!Array.isArray(d.redirect_uris) || d.redirect_uris.length === 0) return null;
  const redirectUris = d.redirect_uris.filter(isAllowedRedirectUri);
  if (redirectUris.length === 0) return null;
  const name = typeof d.client_name === "string" && d.client_name.trim() ? d.client_name.trim().slice(0, 100) : new URL(clientId).hostname;
  return { clientId, name, redirectUris };
}

// --- Dynamic Client Registration (RFC 7591) ---

export type RegistrationRequest = { name: string; redirectUris: string[] };

/** A DCR request body, checked. Public clients only (no secret). */
export function parseRegistration(body: unknown): RegistrationRequest | { error: string } {
  if (!body || typeof body !== "object") return { error: "The body must be a JSON object." };
  const b = body as { client_name?: unknown; redirect_uris?: unknown; token_endpoint_auth_method?: unknown };
  if (!Array.isArray(b.redirect_uris) || b.redirect_uris.length === 0 || b.redirect_uris.length > 5) {
    return { error: "redirect_uris must have between 1 and 5 URIs." };
  }
  if (!b.redirect_uris.every(isAllowedRedirectUri)) {
    return { error: "Each redirect URI must be https, or http on localhost / 127.0.0.1." };
  }
  if (b.token_endpoint_auth_method !== undefined && b.token_endpoint_auth_method !== "none") {
    return { error: "Only public clients (token_endpoint_auth_method none) with PKCE." };
  }
  const name = typeof b.client_name === "string" && b.client_name.trim() ? b.client_name.trim().slice(0, 100) : "Cliente MCP";
  return { name, redirectUris: [...new Set(b.redirect_uris as string[])] };
}
