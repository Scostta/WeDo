import type { NextRequest } from "next/server";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { wedoRoute } from "@/lib/guests";
import { createWedoServer } from "@/lib/mcp/server";
import { verifyAccessToken } from "@/lib/oauth/server";
import { CORS, requestOrigin } from "@/lib/oauth/http";
import { createServiceClient, pocketbase } from "@/lib/pb/server";
import { refreshAllScreens } from "@/lib/revalidate";

/**
 * WeDo's MCP endpoint for Claude (Streamable HTTP, stateless: one server per
 * request). Needs an access token from our OAuth (/oauth/token); without a
 * valid one, 401 with where to find the authorization server.
 */

const MCP_CORS = {
  ...CORS,
  "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID",
  "Access-Control-Expose-Headers": "WWW-Authenticate, Mcp-Session-Id",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
};

function unauthorized(request: NextRequest, error?: "invalid_token") {
  const metadata = `${requestOrigin(request)}/.well-known/oauth-protected-resource/api/mcp`;
  const params = [`resource_metadata="${metadata}"`, ...(error ? [`error="${error}"`] : [])].join(", ");
  return Response.json(
    { error: error ?? "unauthorized", error_description: "Connect WeDo first (OAuth)." },
    { status: 401, headers: { ...MCP_CORS, "WWW-Authenticate": `Bearer ${params}` } },
  );
}

/** A PocketBase session for that person (reused for a few minutes: one route call fewer per request). */
const sessions = new Map<string, { token: string; until: number }>();
async function sessionFor(userId: string) {
  const cached = sessions.get(userId);
  if (cached && cached.until > Date.now()) return cached.token;
  const { token } = await wedoRoute<{ token: string }>(createServiceClient(), "token", { user: userId });
  sessions.set(userId, { token, until: Date.now() + 10 * 60_000 });
  return token;
}

async function handle(request: NextRequest) {
  const auth = request.headers.get("authorization") ?? "";
  const bearer = /^Bearer\s+(\S+)$/i.exec(auth)?.[1];
  if (!bearer) return unauthorized(request);
  const grant = await verifyAccessToken(bearer);
  if (!grant) return unauthorized(request, "invalid_token");

  const pb = pocketbase(await sessionFor(grant.userId));
  const server = createWedoServer({ pb, userId: grant.userId, now: new Date() });
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  try {
    const response = await transport.handleRequest(request);
    // Open screens of the app show the change (Realtime does the rest).
    if (request.method === "POST") refreshAllScreens();
    const headers = new Headers(response.headers);
    for (const [k, v] of Object.entries(MCP_CORS)) headers.set(k, v);
    return new Response(response.body, { status: response.status, headers });
  } finally {
    // JSON responses are complete here; nothing streams after.
    await server.close();
  }
}

export const POST = handle;
export const GET = handle;
export const DELETE = handle;

export function OPTIONS() {
  return new Response(null, { status: 204, headers: MCP_CORS });
}
