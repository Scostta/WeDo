"use server";

import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { appOrigin } from "@/lib/guests";
import { checkAuthorize, issueCode, withParams } from "@/lib/oauth/server";

/** The authorization request is re-checked here: the form's fields are never trusted. */
async function recheck(formData: FormData) {
  const params = Object.fromEntries(new URLSearchParams(String(formData.get("query") ?? "")));
  const origin = await appOrigin();
  return { origin, check: await checkAuthorize(params, origin) };
}

/** «Permitir»: a one-use code, back to the app (Claude) at its checked redirect URI. */
export async function approveAuthorization(formData: FormData): Promise<void> {
  const { origin, check } = await recheck(formData);
  if (!check.ok) {
    if ("redirectTo" in check) redirect(check.redirectTo);
    throw new Error(check.fatal);
  }
  const user = await getUser();
  const code = await issueCode(check.request, user.id);
  redirect(withParams(check.request.redirectUri, { code, state: check.request.state }, origin));
}

/** «Cancelar»: back to the app with access_denied. */
export async function denyAuthorization(formData: FormData): Promise<void> {
  const { origin, check } = await recheck(formData);
  if (!check.ok) {
    if ("redirectTo" in check) redirect(check.redirectTo);
    throw new Error(check.fatal);
  }
  redirect(
    withParams(
      check.request.redirectUri,
      { error: "access_denied", error_description: "The person said no.", state: check.request.state },
      origin,
    ),
  );
}
