import type { NextRequest } from "next/server";
import { CORS, oauthError, oauthJson } from "@/lib/oauth/http";
import { exchangeCode, OAuthError, refreshTokens } from "@/lib/oauth/server";

/** The token endpoint: form-encoded (as Claude sends it); JSON is accepted too. */
async function params(request: NextRequest): Promise<Record<string, string>> {
  const type = request.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    return Object.fromEntries(Object.entries(body).map(([k, v]) => [k, typeof v === "string" ? v : ""]));
  }
  const form = await request.formData().catch(() => null);
  return form ? Object.fromEntries([...form.entries()].map(([k, v]) => [k, typeof v === "string" ? v : ""])) : {};
}

export async function POST(request: NextRequest) {
  const p = await params(request);
  try {
    if (p.grant_type === "authorization_code") {
      if (!p.code || !p.client_id || !p.redirect_uri || !p.code_verifier) {
        return oauthError("invalid_request", "code, client_id, redirect_uri and code_verifier are required.");
      }
      return oauthJson(
        await exchangeCode({ code: p.code, clientId: p.client_id, redirectUri: p.redirect_uri, codeVerifier: p.code_verifier }),
      );
    }
    if (p.grant_type === "refresh_token") {
      if (!p.refresh_token) return oauthError("invalid_request", "refresh_token is required.");
      return oauthJson(await refreshTokens({ refreshToken: p.refresh_token, clientId: p.client_id ?? "" }));
    }
    return oauthError("unsupported_grant_type", "Only authorization_code and refresh_token.");
  } catch (error) {
    if (error instanceof OAuthError) return oauthError(error.error, error.description, error.status);
    console.error("oauth token failed", error);
    return oauthError("server_error", "Something went wrong. Try again.", 500);
  }
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}
