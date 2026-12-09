import type { NextRequest } from "next/server";
import { parseRegistration } from "@/lib/oauth/core";
import { CORS, oauthError, oauthJson } from "@/lib/oauth/http";
import { registerClient } from "@/lib/oauth/server";

/** RFC 7591 Dynamic Client Registration: public clients (PKCE), checked redirect URIs. */
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return oauthError("invalid_client_metadata", "The body must be JSON.");
  }
  const parsed = parseRegistration(body);
  if ("error" in parsed) {
    const field = parsed.error.startsWith("redirect") || parsed.error.startsWith("Each") ? "invalid_redirect_uri" : "invalid_client_metadata";
    return oauthError(field, parsed.error);
  }
  const client = await registerClient(parsed.name, parsed.redirectUris);
  return oauthJson(
    {
      client_id: client.clientId,
      client_name: client.name,
      redirect_uris: client.redirectUris,
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      client_id_issued_at: Math.floor(Date.now() / 1000),
    },
    201,
  );
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}
