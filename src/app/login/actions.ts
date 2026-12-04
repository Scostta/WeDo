"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { pathAfterLogin } from "@/lib/groups";
import { safeNextPath } from "@/lib/redirect";
import { createServiceClient, isNotFound, pocketbase } from "@/lib/pb/server";
import { NEXT_COOKIE, sessionCookie } from "@/lib/pb/session";
import type { UserRecord } from "@/lib/pb/types";
import { randomBytes } from "node:crypto";

export type LoginState = { step: "email" | "code"; email?: string; otpId?: string; error?: string };

const emailSchema = z.email();
const codeSchema = z.string().regex(/^\d{6}$/);
const otpIdSchema = z.string().regex(/^[a-z0-9]{15}$/);

/** The account for this email, created the first time (PocketBase only emails codes to existing accounts). */
async function ensureUser(email: string) {
  const service = createServiceClient();
  try {
    await service.collection("users").getFirstListItem<UserRecord>(service.filter("email = {:email}", { email }), {
      fields: "id",
    });
  } catch (error) {
    if (!isNotFound(error)) throw error;
    // Nobody signs in with it: login is always by email code.
    const password = randomBytes(24).toString("base64url");
    await service.collection("users").create({ email, password, passwordConfirm: password });
  }
}

/** Step 1: email the link + 6-digit code. */
export async function sendCode(_: LoginState, formData: FormData): Promise<LoginState> {
  const email = emailSchema.safeParse(String(formData.get("email") ?? "").trim().toLowerCase());
  if (!email.success) return { step: "email", error: "Escribe un correo válido." };

  try {
    await ensureUser(email.data);
    const { otpId } = await pocketbase().collection("users").requestOTP(email.data);
    // The link in the email may be opened in this same browser: remember where to go.
    (await cookies()).set(NEXT_COOKIE, safeNextPath(formData.get("next")), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 15 * 60,
    });
    return { step: "code", email: email.data, otpId };
  } catch (error) {
    const tooMany = (error as { status?: number }).status === 429;
    return {
      step: "email",
      email: email.data,
      error: tooMany
        ? "Has pedido demasiados correos. Espera un momento y vuelve a probar."
        : "No hemos podido enviar el correo. Vuelve a probar.",
    };
  }
}

/** Step 2: the 6-digit code from the email (what works inside an installed iOS PWA). */
export async function verifyCode(_: LoginState, formData: FormData): Promise<LoginState> {
  const email = emailSchema.safeParse(formData.get("email"));
  const otpId = otpIdSchema.safeParse(formData.get("otpId"));
  const token = codeSchema.safeParse(String(formData.get("token") ?? "").replace(/\s/g, ""));
  if (!email.success || !otpId.success) return { step: "email", error: "Escribe un correo válido." };
  if (!token.success) {
    return { step: "code", email: email.data, otpId: otpId.data, error: "El código tiene 6 números." };
  }

  const pb = pocketbase();
  try {
    await pb.collection("users").authWithOTP(otpId.data, token.data);
  } catch {
    return { step: "code", email: email.data, otpId: otpId.data, error: "Código incorrecto o caducado." };
  }
  const store = await cookies();
  store.set(sessionCookie(pb.authStore.token));
  store.delete(NEXT_COOKIE);
  redirect(await pathAfterLogin(formData.get("next"), pb));
}
