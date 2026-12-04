import PocketBase from "pocketbase";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { pbUrl } from "./env";
import { SESSION_COOKIE } from "./session";

/** A server-side client: no auto-cancelling of parallel requests, never cached by Next. */
export function pocketbase(token?: string | null): PocketBase {
  const pb = new PocketBase(pbUrl());
  pb.autoCancellation(false);
  pb.beforeSend = (url, options) => ({ url, options: { ...options, cache: "no-store" } });
  if (token) pb.authStore.save(token, null);
  return pb;
}

/** Client acting as the signed-in person: the collections' API rules decide what it sees. */
export async function createClient(): Promise<PocketBase> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  // Tell Cache Components this is request-time IO.
  await io();
  return pocketbase(token);
}

/**
 * The app's service account (a PocketBase superuser): sees everything. Only for
 * what a person can't do with their own permissions, after checking who they
 * are: creating and joining groups, notifications, the every-minute clock.
 */
export function createServiceClient(): PocketBase {
  const token = process.env.PB_SERVICE_TOKEN;
  if (!token) throw new Error("Falta PB_SERVICE_TOKEN (ver .env.example).");
  return pocketbase(token);
}

/** PocketBase answered «not found / not allowed» (API rules hide what isn't yours). */
export function isNotFound(error: unknown): boolean {
  const status = (error as { status?: number }).status;
  return status === 404 || status === 403;
}
