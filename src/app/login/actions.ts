"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { pathAfterLogin } from "@/lib/groups";
import { safeNextPath } from "@/lib/redirect";
import { createClient } from "@/lib/supabase/server";

export type LoginState = { step: "email" | "code"; email?: string; error?: string };

const emailSchema = z.email();
const codeSchema = z.string().regex(/^\d{6}$/);

/** Step 1: email the link + 6-digit code. */
export async function sendCode(_: LoginState, formData: FormData): Promise<LoginState> {
  const email = emailSchema.safeParse(String(formData.get("email") ?? "").trim().toLowerCase());
  if (!email.success) return { step: "email", error: "Escribe un correo válido." };

  const next = safeNextPath(formData.get("next"));
  const origin = (await headers()).get("origin") ?? "";
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: email.data,
    options: {
      shouldCreateUser: true,
      // Always carries `?next=`: the email template appends `&token_hash=…&type=email`.
      emailRedirectTo: `${origin}/auth/confirm?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) {
    return {
      step: "email",
      email: email.data,
      error:
        error.status === 429
          ? "Has pedido demasiados correos. Espera un momento y vuelve a probar."
          : "No hemos podido enviar el correo. Vuelve a probar.",
    };
  }
  return { step: "code", email: email.data };
}

/** Step 2: the 6-digit code from the email (what works inside an installed iOS PWA). */
export async function verifyCode(_: LoginState, formData: FormData): Promise<LoginState> {
  const email = emailSchema.safeParse(formData.get("email"));
  const token = codeSchema.safeParse(String(formData.get("token") ?? "").replace(/\s/g, ""));
  if (!email.success) return { step: "email", error: "Escribe un correo válido." };
  if (!token.success) return { step: "code", email: email.data, error: "El código tiene 6 números." };

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email: email.data, token: token.data, type: "email" });
  if (error) return { step: "code", email: email.data, error: "Código incorrecto o caducado." };

  redirect(await pathAfterLogin(formData.get("next")));
}
