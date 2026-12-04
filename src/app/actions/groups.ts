"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ACTIVE_GROUP_COOKIE, getMyGroups } from "@/lib/groups";
import { createClient } from "@/lib/supabase/server";

export type GroupFormState = { error?: string };

const groupName = z.string().trim().min(1, "Ponle un nombre al grupo.").max(60, "Máximo 60 letras.");
const displayName = z.string().trim().min(1, "Escribe tu nombre.").max(40, "Máximo 40 letras.");
const inviteCode = z
  .string()
  .transform((s) => s.toUpperCase().replace(/[^A-Z0-9]/g, ""))
  .refine((s) => s.length === 8, "El código tiene 8 letras o números, como CASA-4KQ7.");

/**
 * Every screen shows the active group, and the client keeps recently visited
 * tabs alive, so a group change must drop all of them, not just the current one.
 */
function refreshAllScreens() {
  revalidatePath("/", "layout");
}

async function setActiveGroup(groupId: string) {
  (await cookies()).set(ACTIVE_GROUP_COOKIE, groupId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}

function firstError(error: z.ZodError) {
  return error.issues[0]?.message ?? "Revisa los datos.";
}

export async function createGroup(_: GroupFormState, formData: FormData): Promise<GroupFormState> {
  const parsed = z
    .object({ name: groupName, displayName })
    .safeParse({ name: formData.get("name"), displayName: formData.get("displayName") });
  if (!parsed.success) return { error: firstError(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_group", {
    p_name: parsed.data.name,
    p_display_name: parsed.data.displayName,
  });
  if (error || !data) return { error: "No hemos podido crear el grupo. Vuelve a probar." };

  await setActiveGroup(data);
  refreshAllScreens();
  redirect("/tareas");
}

export async function joinGroup(_: GroupFormState, formData: FormData): Promise<GroupFormState> {
  const parsed = z
    .object({ code: inviteCode, displayName })
    .safeParse({ code: formData.get("code") ?? "", displayName: formData.get("displayName") });
  if (!parsed.success) return { error: firstError(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("join_group", {
    p_code: parsed.data.code,
    p_display_name: parsed.data.displayName,
  });
  if (error?.code === "P0002") return { error: "Ese código no existe. Revísalo con quien te lo pasó." };
  if (error || !data) return { error: "No hemos podido unirte al grupo. Vuelve a probar." };

  await setActiveGroup(data);
  refreshAllScreens();
  redirect("/tareas");
}

export async function switchGroup(groupId: string): Promise<void> {
  const id = z.uuid().parse(groupId);
  const groups = await getMyGroups();
  if (!groups.some((g) => g.id === id)) return;
  await setActiveGroup(id);
  refreshAllScreens();
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  // Only this device: the same person may be signed in on their phone and laptop.
  await supabase.auth.signOut({ scope: "local" });
  (await cookies()).delete(ACTIVE_GROUP_COOKIE);
  refreshAllScreens();
  redirect("/login");
}
