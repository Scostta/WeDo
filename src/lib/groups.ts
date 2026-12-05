import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type PocketBase from "pocketbase";
import { getUser } from "@/lib/auth";
import { safeNextPath } from "@/lib/redirect";
import { anyOf } from "@/lib/pb/filter";
import { createClient } from "@/lib/pb/server";
import { tokenPayload } from "@/lib/pb/session";
import type { GroupRecord, MemberRecord, TaskRecord } from "@/lib/pb/types";

export const ACTIVE_GROUP_COOKIE = "wedo_group";

/** The group the tabs show (one year; any member of several groups switches it). */
export function activeGroupCookie(groupId: string) {
  return {
    name: ACTIVE_GROUP_COOKIE,
    value: groupId,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  };
}

export type Role = "admin" | "member";

export type MyGroup = {
  id: string;
  name: string;
  inviteCode: string;
  role: Role;
  displayName: string;
  memberCount: number;
  pendingCount: number;
};

export type Member = {
  userId: string;
  displayName: string;
  role: Role;
  pendingCount: number;
};

/** My memberships, oldest first, with each group. */
async function myMemberships(pb: PocketBase, userId: string) {
  return pb.collection("group_members").getFullList<MemberRecord & { expand?: { group?: GroupRecord } }>({
    filter: pb.filter("user = {:userId}", { userId }),
    expand: "group",
    sort: "created",
  });
}

/** Groups I belong to, oldest first, with how many members and pending tasks each has. */
export const getMyGroups = cache(async (): Promise<MyGroup[]> => {
  const [user, pb] = await Promise.all([getUser(), createClient()]);
  const mine = (await myMemberships(pb, user.id)).filter((m) => m.expand?.group);
  if (mine.length === 0) return [];

  const inMine = anyOf(pb, mine.map((m) => m.group));
  const [members, pending] = await Promise.all([
    pb.collection("group_members").getFullList<Pick<MemberRecord, "group">>({ filter: inMine, fields: "group" }),
    pb
      .collection("tasks")
      .getFullList<Pick<TaskRecord, "group">>({ filter: `(${inMine}) && done_at = ""`, fields: "group" }),
  ]);
  const count = (list: { group: string }[], id: string) => list.filter((x) => x.group === id).length;

  return mine.map((m) => ({
    id: m.group,
    name: m.expand!.group!.name,
    inviteCode: m.expand!.group!.invite_code,
    role: m.role,
    displayName: m.display_name,
    memberCount: count(members, m.group),
    pendingCount: count(pending, m.group),
  }));
});

/**
 * The group chosen in the switcher (cookie), checked against my memberships.
 * Falls back to my first group; with no groups at all, sends me to /empezar.
 */
export const getActiveGroup = cache(async () => {
  const groups = await getMyGroups();
  const chosen = (await cookies()).get(ACTIVE_GROUP_COOKIE)?.value;
  const active = groups.find((g) => g.id === chosen) ?? groups[0];
  if (!active) redirect("/empezar");
  return { active, groups };
});

/** Members of a group with how many pending tasks each one has. */
export async function getMembers(groupId: string): Promise<Member[]> {
  const pb = await createClient();
  const inGroup = pb.filter("group = {:groupId}", { groupId });
  const [members, pending] = await Promise.all([
    pb.collection("group_members").getFullList<MemberRecord>({ filter: inGroup, sort: "created" }),
    pb
      .collection("tasks")
      .getFullList<Pick<TaskRecord, "assignee">>({ filter: `${inGroup} && done_at = ""`, fields: "assignee" }),
  ]);

  const counts = new Map<string, number>();
  for (const t of pending) counts.set(t.assignee, (counts.get(t.assignee) ?? 0) + 1);

  return members.map((m) => ({
    userId: m.user,
    displayName: m.display_name,
    role: m.role,
    pendingCount: counts.get(m.user) ?? 0,
  }));
}

/**
 * Where to go right after signing in: `next`, except that someone without a
 * group goes straight to /empezar instead of bouncing through the tabs.
 * `pb` is the client just signed in (its cookie isn't readable yet).
 */
export async function pathAfterLogin(next: unknown, pb: PocketBase): Promise<string> {
  const path = safeNextPath(next);
  if (path.startsWith("/empezar")) return path;
  const userId = tokenPayload(pb.authStore.token)?.id ?? "";
  const { totalItems } = await pb
    .collection("group_members")
    .getList(1, 1, { filter: pb.filter("user = {:userId}", { userId }), fields: "id" });
  return totalItems > 0 ? path : "/empezar";
}
