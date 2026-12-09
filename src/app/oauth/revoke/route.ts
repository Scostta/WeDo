import type { NextRequest } from "next/server";
import { CORS } from "@/lib/oauth/http";
import { revokeToken } from "@/lib/oauth/server";

/** RFC 7009: ends the connection a token belongs to. Always 200 (even for an unknown token). */
export async function POST(request: NextRequest) {
  const form = await request.formData().catch(() => null);
  const token = form?.get("token");
  if (typeof token === "string") await revokeToken(token).catch((error: unknown) => console.error("oauth revoke failed", error));
  return new Response(null, { status: 200, headers: { "Cache-Control": "no-store", ...CORS } });
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}
