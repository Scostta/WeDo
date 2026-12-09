import type { NextRequest } from "next/server";
import { CORS, requestOrigin } from "@/lib/oauth/http";
import { protectedResourceMetadata } from "@/lib/oauth/server";

/** RFC 9728: the MCP endpoint (/api/mcp) and its authorization server. */
export function GET(request: NextRequest) {
  return Response.json(protectedResourceMetadata(requestOrigin(request)), { headers: CORS });
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}
