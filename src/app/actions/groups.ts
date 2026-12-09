"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getUser, optionalUser } from "@/lib/auth";
import {
  appOrigin,
  createGuest,
  deleteGuests,
  isConflict,
  qrSvg,
  signInAs,
  wedoRoute,
} from "@/lib/guests";
import { isEmoji } from "@/lib/group-icons";
import { ACTIVE_GROUP_COOKIE, activeGroupCookie, getActiveGroup, getMembers } from "@/lib/groups";
import { DEVICE_CODE_MINUTES, hashAccessCode, newInviteCode, normalizeInviteCode } from "@/lib/invite";
import { deviceUrl, inviteUrl } from "@/lib/links";
import { checkParticipants, cleanName, MAX_PARTICIPANTS, nameError, sameName } from "@/lib/participants";
import { pbId } from "@/lib/pb/ids";
import { createClient, createServiceClient, isNotFound } from "@/lib/pb/server";
import { SESSION_COOKIE } from "@/lib/pb/session";
import type { GroupRecord, MemberRecord } from "@/lib/pb/types";
import { refreshAllScreens } from "@/lib/revalidate";

export type FormState = { error?: string };

/** The link and QR to share a group. */
export type ShareInfo = { name: string; url: string; qr: string };

const groupName = z.string().trim().min(1, "Ponle un nombre al grupo.").max(60, "Máximo 60 letras.");
const inviteCode = z
  .string()
  .transform((s) => normalizeInviteCode(s) ?? "")
  .refine((s) => s.length === 9, "Código incorrecto.");

async function setActiveGroup(groupId: string) {
  (await cookies()).set(activeGroupCookie(groupId));
}

const nowIso = () => new Date().toISOString();

/** The group's link and its QR (built here: the URL depends on the host). */
async function shareInfo(name: string, code: string): Promise<ShareInfo> {
  const url = inviteUrl(await appOrigin(), code);
  return { name, url, qr: await qrSvg(url) };
}

/** The link and QR of one of my groups. */
export async function getShareInfo(groupId: string): Promise<ShareInfo> {
  const { active } = await getActiveGroup(pbId.parse(groupId));
  return shareInfo(active.name, active.inviteCode);
}

const groupIcon = z.string().refine((s) => s === "" || isEmoji(s), "El icono tiene que ser un emoji.");

/** Any member renames the group or changes its icon (the API rules check membership too). */
export async function updateGroup(groupId: string, patch: { name?: string; icon?: string }): Promise<FormState> {
  const parsed = z.object({ name: groupName.optional(), icon: groupIcon.optional() }).safeParse(patch);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa los datos." };
  const { active } = await getActiveGroup(pbId.parse(groupId));
  try {
    await (await createClient()).collection("groups").update(active.id, parsed.data);
  } catch {
    return { error: "No se ha podido guardar. Vuelve a probar." };
  }
  refreshAllScreens();
  return {};
}

// ---------------------------------------------------------------------------
// Create a group (no account needed: the first time, this device gets one)
// ---------------------------------------------------------------------------

/**
 * Deletes the group for everyone: its tasks, categories, members and
 * notifications go with it. Only its admin, typing its name to confirm.
 * Participants who never joined only existed for this group: they go too.
 */
export async function deleteGroup(groupId: string, confirmName: string): Promise<FormState> {
  const { active } = await getActiveGroup(pbId.parse(groupId));
  if (active.role !== "admin") return { error: "Solo quien administra el grupo puede borrarlo." };
  if (!sameName(String(confirmName ?? ""), active.name)) return { error: `Escribe «${active.name}» para confirmar.` };

  const service = createServiceClient();
  try {
    const free = await service.collection("group_members").getFullList<Pick<MemberRecord, "user">>({
      filter: service.filter("group = {:group} && joined_at = ''", { group: active.id }),
      fields: "user",
    });
    await service.collection("groups").delete(active.id);
    await deleteGuests(service, free.map((m) => m.user));
  } catch {
    return { error: "No se ha podido borrar el grupo. Vuelve a probar." };
  }

  const store = await cookies();
  if (store.get(ACTIVE_GROUP_COOKIE)?.value === active.id) store.delete(ACTIVE_GROUP_COOKIE);
  refreshAllScreens();
  redirect("/grupos");
}

const newGroup = z.object({
  name: groupName,
  icon: groupIcon.default(""),
  myName: z.string(),
  participants: z.array(z.string().max(200)).max(MAX_PARTICIPANTS + 10),
});

/**
 * Creates the group with me as admin and a free participant for each other
 * name. Without a session, I'm a new person and this device signs in as me.
 */
export async function createGroup(
  input: z.input<typeof newGroup>,
): Promise<{ error: string } | { groupId: string; share: ShareInfo }> {
  const parsed = newGroup.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa los datos." };
  const people = checkParticipants(parsed.data.myName, parsed.data.participants);
  if (!people.ok) return { error: people.error };

  const me = await optionalUser();
  const service = createServiceClient();
  const created: string[] = [];
  let groupId = "";
  let inviteCode = "";
  try {
    let userId = me?.id ?? "";
    if (!userId) {
      userId = await createGuest(service);
      created.push(userId);
    }
    // A new code until it's free (31^8 codes: a clash is very unlikely).
    for (let attempt = 0; attempt < 5 && !groupId; attempt++) {
      try {
        const code = newInviteCode();
        const group = await service
          .collection("groups")
          .create<GroupRecord>({ name: parsed.data.name, icon: parsed.data.icon, invite_code: code, created_by: userId });
        groupId = group.id;
        inviteCode = code;
      } catch (error) {
        if ((error as { status?: number }).status !== 400) throw error;
      }
    }
    if (!groupId) throw new Error("no free invite code");

    await service
      .collection("group_members")
      .create({ group: groupId, user: userId, role: "admin", display_name: people.myName, joined_at: nowIso() });
    for (const name of people.others) {
      const guest = await createGuest(service);
      created.push(guest);
      await service.collection("group_members").create({ group: groupId, user: guest, role: "member", display_name: name });
    }
    if (!me) await signInAs(service, userId);
  } catch {
    if (groupId) await service.collection("groups").delete(groupId).catch(() => {});
    await deleteGuests(service, created);
    return { error: "No hemos podido crear el grupo. Vuelve a probar." };
  }

  await setActiveGroup(groupId);
  refreshAllScreens();
  return { groupId, share: await shareInfo(parsed.data.name, inviteCode) };
}

// ---------------------------------------------------------------------------
// Join from the link: «¿Quién eres?»
// ---------------------------------------------------------------------------

async function groupByCode(code: string): Promise<GroupRecord | null> {
  const service = createServiceClient();
  try {
    return await service
      .collection("groups")
      .getFirstListItem<GroupRecord>(service.filter("invite_code = {:code}", { code }));
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

/** Already in the group: just open it. */
async function alreadyIn(groupId: string, userId: string): Promise<boolean> {
  const service = createServiceClient();
  const { totalItems } = await service.collection("group_members").getList(1, 1, {
    filter: service.filter("group = {:group} && user = {:user}", { group: groupId, user: userId }),
    fields: "id",
  });
  return totalItems > 0;
}

async function enter(groupId: string): Promise<never> {
  await setActiveGroup(groupId);
  refreshAllScreens();
  // /listo: on an iPhone in Safari, how to install first; anywhere else, straight to the group.
  redirect(`/listo?grupo=${groupId}`);
}

const LINK_BROKEN = "Este enlace ya no funciona. Pide uno nuevo a quien te lo pasó.";
const FAILED = "No hemos podido unirte al grupo. Vuelve a probar.";

/** «Soy Marcos»: takes a free participant (merged into me if this device is already someone). */
export async function takeParticipant(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = z
    .object({ code: inviteCode, member: pbId })
    .safeParse({ code: formData.get("code") ?? "", member: formData.get("member") });
  if (!parsed.success) return { error: LINK_BROKEN };

  const group = await groupByCode(parsed.data.code);
  if (!group) return { error: LINK_BROKEN };
  const me = await optionalUser();
  if (me && (await alreadyIn(group.id, me.id))) return enter(group.id);

  const service = createServiceClient();
  try {
    const member = await service.collection("group_members").getOne<MemberRecord>(parsed.data.member);
    if (member.group !== group.id) return { error: LINK_BROKEN };
    if (me) {
      await wedoRoute(service, "claim", { member: member.id, into: me.id });
    } else {
      const { user, token } = await wedoRoute<{ user: string; token: string }>(service, "claim", { member: member.id });
      await signInAs(service, user, token);
    }
  } catch (error) {
    if (isConflict(error)) return { error: "Alguien acaba de entrar con ese nombre. Elige el tuyo." };
    if (isNotFound(error)) return { error: LINK_BROKEN };
    return { error: FAILED };
  }
  return enter(group.id);
}

/** «No estoy en la lista»: joins with a new name. */
export async function joinAsNew(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = z
    .object({ code: inviteCode, name: z.string() })
    .safeParse({ code: formData.get("code") ?? "", name: formData.get("name") ?? "" });
  if (!parsed.success) return { error: LINK_BROKEN };

  const group = await groupByCode(parsed.data.code);
  if (!group) return { error: LINK_BROKEN };
  const me = await optionalUser();
  if (me && (await alreadyIn(group.id, me.id))) return enter(group.id);

  const service = createServiceClient();
  const names = await service.collection("group_members").getFullList<Pick<MemberRecord, "display_name">>({
    filter: service.filter("group = {:group}", { group: group.id }),
    fields: "display_name",
  });
  const error = nameError(parsed.data.name, names.map((n) => n.display_name));
  if (error) {
    return { error: error.startsWith("Ya hay") ? `${error} Si eres tú, elígelo en la lista.` : error };
  }

  const created: string[] = [];
  try {
    const userId = me?.id ?? (await createGuest(service));
    if (!me) created.push(userId);
    await service.collection("group_members").create({
      group: group.id,
      user: userId,
      role: "member",
      display_name: cleanName(parsed.data.name),
      joined_at: nowIso(),
    });
    if (!me) await signInAs(service, userId);
  } catch {
    await deleteGuests(service, created);
    return { error: FAILED };
  }
  return enter(group.id);
}

// ---------------------------------------------------------------------------
// Grupo › Miembros: add, remove and free participants
// ---------------------------------------------------------------------------

/** A member of one of my groups, or null. */
async function memberOfMyGroup(groupId: string, memberId: string) {
  const id = pbId.safeParse(memberId);
  if (!id.success) return null;
  const [{ active }, user] = await Promise.all([getActiveGroup(pbId.parse(groupId)), getUser()]);
  const members = await getMembers(active.id);
  const member = members.find((m) => m.memberId === id.data);
  return member ? { member, me: user, group: active } : null;
}

export async function addParticipant(groupId: string, _: FormState, formData: FormData): Promise<FormState> {
  const { active } = await getActiveGroup(pbId.parse(groupId));
  const members = await getMembers(active.id);
  const name = String(formData.get("name") ?? "");
  const error = nameError(name, members.map((m) => m.displayName));
  if (error) return { error };

  const service = createServiceClient();
  let guest = "";
  try {
    guest = await createGuest(service);
    await service
      .collection("group_members")
      .create({ group: active.id, user: guest, role: "member", display_name: cleanName(name) });
  } catch {
    if (guest) await deleteGuests(service, [guest]);
    return { error: "No hemos podido añadirlo. Vuelve a probar." };
  }
  refreshAllScreens();
  return {};
}

/** Only someone who hasn't joined and has no tasks (nothing would be lost). */
export async function removeParticipant(groupId: string, memberId: string): Promise<FormState> {
  const found = await memberOfMyGroup(groupId, memberId);
  if (!found) return { error: "Esa persona ya no está en el grupo." };
  const { member } = found;
  if (member.joined) return { error: `${member.displayName} ya ha entrado en el grupo.` };
  if (member.taskCount > 0) return { error: `${member.displayName} tiene tareas. Reasígnalas antes.` };

  // Only in this group: deleting the person takes the membership with it.
  await createServiceClient().collection("users").delete(member.userId);
  refreshAllScreens();
  return {};
}

/**
 * Makes someone admin (or stops them being one). Only an admin, and only for
 * someone who has joined. Nobody demotes themselves, so a group always keeps
 * at least one admin.
 */
export async function setAdmin(groupId: string, memberId: string, admin: boolean): Promise<FormState> {
  const found = await memberOfMyGroup(groupId, memberId);
  if (!found) return { error: "Esa persona ya no está en el grupo." };
  const { member, me, group } = found;
  if (group.role !== "admin") return { error: "Solo quien administra el grupo puede nombrar admins." };
  if (member.userId === me.id) return { error: "No puedes cambiar tu propio papel." };
  if (!member.joined) return { error: `${member.displayName} tiene que entrar en el grupo antes.` };

  try {
    await createServiceClient()
      .collection("group_members")
      .update(member.memberId, { role: admin ? "admin" : "member" });
  } catch {
    return { error: "No se ha podido cambiar. Vuelve a probar." };
  }
  refreshAllScreens();
  return {};
}

/**
 * «Ha cambiado de móvil»: the participant is free again in this group, with
 * their tasks, so they can pick their name from the link on the new phone.
 */
export async function releaseParticipant(groupId: string, memberId: string): Promise<FormState> {
  const found = await memberOfMyGroup(groupId, memberId);
  if (!found) return { error: "Esa persona ya no está en el grupo." };
  const { member, me } = found;
  if (member.userId === me.id) return { error: "Para usar tu cuenta en otro móvil, usa «Abrir en otro dispositivo»." };
  if (!member.joined) return {};

  const service = createServiceClient();
  const guest = await createGuest(service);
  try {
    await wedoRoute(service, "release", { member: member.memberId, guest });
  } catch {
    await deleteGuests(service, [guest]);
    return { error: "No hemos podido hacerlo. Vuelve a probar." };
  }
  refreshAllScreens();
  return {};
}

// ---------------------------------------------------------------------------
// My account on another device
// ---------------------------------------------------------------------------

export type DeviceLink = { code: string; url: string; qr: string; expiresAt: string };

/** A one-time code (10 minutes) to open my account on another device. Older unused ones stop working. */
export async function createDeviceLink(): Promise<DeviceLink> {
  const user = await getUser();
  const service = createServiceClient();
  const old = await service
    .collection("device_links")
    .getFullList({ filter: service.filter("user = {:user}", { user: user.id }), fields: "id" });
  for (const link of old) await service.collection("device_links").delete(link.id).catch(() => {});

  const code = newInviteCode();
  // PocketBase decides when it expires (10 minutes from `created`); this is only for the countdown.
  const expiresAt = new Date(Date.now() + DEVICE_CODE_MINUTES * 60_000).toISOString();
  await service.collection("device_links").create({ user: user.id, code_hash: hashAccessCode(code) });
  const url = deviceUrl(await appOrigin(), code);
  return { code, url, qr: await qrSvg(url), expiresAt };
}

/** Typed («Tengo un código») or from /dispositivo/<code>: this device becomes that person. */
export async function enterWithCode(_: FormState, formData: FormData): Promise<FormState> {
  const code = normalizeInviteCode(String(formData.get("code") ?? ""));
  if (!code) return { error: "El código tiene 8 letras o números, como K7QM-3XPA." };

  const service = createServiceClient();
  let firstGroup = "";
  try {
    const { user, token } = await wedoRoute<{ user: string; token: string }>(service, "device-link", {
      codeHash: hashAccessCode(code),
    });
    await signInAs(service, user, token);
    // A new device has no «last group» yet: open the first one (or the list).
    const [first] = await service.collection("group_members").getFullList<Pick<MemberRecord, "group">>({
      filter: service.filter("user = {:user}", { user }),
      sort: "created",
      fields: "group",
    });
    firstGroup = first?.group ?? "";
  } catch (error) {
    if (isNotFound(error)) return { error: "Código incorrecto o caducado. Crea otro en tu otro dispositivo." };
    return { error: "No hemos podido entrar. Vuelve a probar." };
  }
  const store = await cookies();
  if (firstGroup) store.set(activeGroupCookie(firstGroup));
  else store.delete(ACTIVE_GROUP_COOKIE);
  refreshAllScreens();
  // Signing in to authorize an app (the Claude connector): back to its consent page.
  const next = String(formData.get("next") ?? "");
  if (next.startsWith("/oauth/authorize?")) redirect(next);
  redirect(firstGroup ? `/${firstGroup}/tareas` : "/grupos");
}

// ---------------------------------------------------------------------------

/** Signs out on this device only: the same person may be signed in on their phone and laptop. */
export async function signOut(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  store.delete(ACTIVE_GROUP_COOKIE);
  refreshAllScreens();
  redirect("/bienvenida");
}
