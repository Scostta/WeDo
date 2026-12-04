/** The session is the PocketBase auth token, in an httpOnly cookie. */
export const SESSION_COOKIE = "wedo_session";

/** Where to go after the link in the login email (set when the code is sent). */
export const NEXT_COOKIE = "wedo_next";

/** The token is renewed when it has less than this left (it lasts 30 days). */
export const RENEW_BEFORE_SECONDS = 20 * 24 * 60 * 60;

export type TokenPayload = { id: string; exp: number; type: string; collectionId: string };

/**
 * Reads the token's claims WITHOUT verifying the signature: only to decide
 * redirects and renewals. Who you are is always checked by PocketBase.
 */
export function tokenPayload(token: string | undefined | null): TokenPayload | null {
  const part = token?.split(".")[1];
  if (!part) return null;
  try {
    const json = JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Partial<TokenPayload>;
    if (typeof json.id !== "string" || typeof json.exp !== "number" || json.type !== "auth") return null;
    return json as TokenPayload;
  } catch {
    return null;
  }
}

/** Unexpired session token (by its claims). */
export function isLive(payload: TokenPayload | null, now = Date.now()): payload is TokenPayload {
  return payload !== null && payload.exp * 1000 > now;
}

export function sessionCookie(token: string) {
  const payload = tokenPayload(token);
  const maxAge = payload ? Math.max(0, Math.floor(payload.exp - Date.now() / 1000)) : 0;
  return {
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}
