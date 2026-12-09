import { randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import QRCode from "qrcode";
import type PocketBase from "pocketbase";
import { sessionCookie } from "@/lib/pb/session";

/**
 * People without email: every participant is a PocketBase user with a made-up
 * address that is never written to (`.invalid` can't be delivered). The e2e
 * tests use their own domain so their cleanup finds them.
 */
export function guestEmail(): string {
  const domain = process.env.WEDO_GUEST_DOMAIN || "invitado.wedo.invalid";
  return `${randomBytes(9).toString("hex")}@${domain}`;
}

/** A new person with no group yet. Nobody signs in with a password: sessions come from the service account. */
export async function createGuest(service: PocketBase): Promise<string> {
  const password = randomBytes(24).toString("base64url");
  const user = await service
    .collection("users")
    .create<{ id: string }>({ email: guestEmail(), password, passwordConfirm: password }, { fields: "id" });
  return user.id;
}

/** Deletes people created by a step that then failed (best effort). */
export async function deleteGuests(service: PocketBase, ids: string[]) {
  for (const id of ids) await service.collection("users").delete(id).catch(() => {});
}

/** POST to one of WeDo's own PocketBase routes (pb/pb_hooks/wedo.pb.js), as the service account. */
export function wedoRoute<T>(service: PocketBase, path: "token" | "claim" | "release" | "device-link", body: object) {
  return service.send<T>(`/api/wedo/${path}`, { method: "POST", body });
}

/** Signs this device in as `userId` (session cookie). */
export async function signInAs(service: PocketBase, userId: string, token?: string) {
  const value = token ?? (await wedoRoute<{ token: string }>(service, "token", { user: userId })).token;
  (await cookies()).set(sessionCookie(value));
}

/** https://host of this request (Vercel sets x-forwarded-*). */
export async function appOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** A QR code as inline SVG (ink on white, so any camera reads it). */
export function qrSvg(text: string): Promise<string> {
  return QRCode.toString(text, {
    type: "svg",
    margin: 1,
    errorCorrectionLevel: "M",
    color: { dark: "#1C1836", light: "#FFFFFF" },
  });
}

/** PocketBase answered 409 (someone took that participant first). */
export function isConflict(error: unknown): boolean {
  return (error as { status?: number }).status === 409;
}
