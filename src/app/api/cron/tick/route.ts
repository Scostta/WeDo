import { timingSafeEqual } from "node:crypto";
import { runTick } from "@/lib/push/tick";

/** Constant-time check of `Authorization: Bearer <CRON_SECRET>`. */
function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") ?? "";
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * The every-minute clock (called by pg_cron + pg_net, see the notifications
 * migration): creates due reminders and digests and sends pending pushes.
 * Idempotent, so an extra or repeated call does no harm.
 */
export async function POST(request: Request) {
  if (!authorized(request)) return Response.json({ error: "unauthorized" }, { status: 401 });
  try {
    return Response.json(await runTick());
  } catch (error) {
    console.error("cron tick failed", error);
    return Response.json({ error: "tick failed" }, { status: 500 });
  }
}

export const GET = POST;
