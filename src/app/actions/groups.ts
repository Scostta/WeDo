"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getUser } from "@/lib/auth";
import { ACTIVE_GROUP_COOKIE, getMyGroups } from "@/lib/groups";
import { newInviteCode, normalizeInviteCode } from "@/lib/invite";
import { pbId } from "@/lib/pb/ids";
import { createServiceClient, isNotFound } from "@/lib/pb/server";
import { SESSION_COOKIE } from "@/lib/pb/session";
import type { GroupRecord, MemberRecord } from "@/lib/pb/types";
import { refreshAllScreens } from "@/lib/revalidate";

export type GroupFormState = { error?: string };

const groupName = z.string().trim().min(1, "Ponle un nombre al grupo.").max(60, "Máximo 60 letras.");
const displayName = z.string().trim().min(1, "Escribe tu nombre.").max(40, "Máximo 40 letras.");
const inviteCode = z
  .string()
  .transform((s) => normalizeInviteCode(s) ?? "")
  .refine((s) => s.length === 9, "El código tiene 8 letras o números, como CASA-4KQ7.");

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

/** Creates a group with me as its admin. Groups are created by the service account, never directly. */
export async function createGroup(_: GroupFormState, formData: FormData): Promise<GroupFormState> {
  const parsed = z
    .object({ name: groupName, displayName })
    .safeParse({ name: formData.get("name"), displayName: formData.get("displayName") });
  if (!parsed.success) return { error: firstError(parsed.error) };

  const user = await getUser();
  const service = createServiceClient();
  let groupId: string | null = null;
  try {
    // A new code until it's free (31^8 codes: a clash is very unlikely).
    for (let attempt = 0; attempt < 5 && !groupId; attempt++) {
      try {
        const group = await service
          .collection("groups")
          .create<GroupRecord>({ name: parsed.data.name, invite_code: newInviteCode(), created_by: user.id });
        groupId = group.id;
      } catch (error) {
        if ((error as { status?: number }).status !== 400) throw error;
      }
    }
    if (!groupId) throw new Error("no free invite code");
    await service
      .collection("group_members")
      .create({ group: groupId, user: user.id, role: "admin", display_name: parsed.data.displayName });
  } catch {
    if (groupId) await service.collection("groups").delete(groupId).catch(() => {});
    return { error: "No hemos podido crear el grupo. Vuelve a probar." };
  }

  await setActiveGroup(groupId);
  refreshAllScreens();
  redirect("/tareas");
}

/** Joins the group with that invite code (no-op if I'm already in it). */
export async function joinGroup(_: GroupFormState, formData: FormData): Promise<GroupFormState> {
  const parsed = z
    .object({ code: inviteCode, displayName })
    .safeParse({ code: formData.get("code") ?? "", displayName: formData.get("displayName") });
  if (!parsed.success) return { error: firstError(parsed.error) };

  const user = await getUser();
  const service = createServiceClient();
  let group: GroupRecord;
  try {
    group = await service
      .collection("groups")
      .getFirstListItem<GroupRecord>(service.filter("invite_code = {:code}", { code: parsed.data.code }));
  } catch (error) {
    if (isNotFound(error)) return { error: "Ese código no existe. Revísalo con quien te lo pasó." };
    return { error: "No hemos podido unirte al grupo. Vuelve a probar." };
  }

  try {
    const already = await service.collection("group_members").getList<MemberRecord>(1, 1, {
      filter: service.filter("group = {:group} && user = {:user}", { group: group.id, user: user.id }),
    });
    if (already.totalItems === 0) {
      await service
        .collection("group_members")
        .create({ group: group.id, user: user.id, role: "member", display_name: parsed.data.displayName });
    }
  } catch {
    return { error: "No hemos podido unirte al grupo. Vuelve a probar." };
  }

  await setActiveGroup(group.id);
  refreshAllScreens();
  redirect("/tareas");
}

export async function switchGroup(groupId: string): Promise<void> {
  const id = pbId.parse(groupId);
  const groups = await getMyGroups();
  if (!groups.some((g) => g.id === id)) return;
  await setActiveGroup(id);
  refreshAllScreens();
}

/** Signs out on this device only: the same person may be signed in on their phone and laptop. */
export async function signOut(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  store.delete(ACTIVE_GROUP_COOKIE);
  refreshAllScreens();
  redirect("/login");
}
