import type { NextRequest } from "next/server";
import { CORS, requestOrigin } from "@/lib/oauth/http";
import { authorizationServerMetadata } from "@/lib/oauth/server";

/** RFC 8414: WeDo's authorization server (for the Claude connector). */
export function GET(request: NextRequest) {
  return Response.json(authorizationServerMetadata(requestOrigin(request)), { headers: CORS });
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}
