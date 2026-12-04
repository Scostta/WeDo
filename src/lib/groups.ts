import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { safeNextPath } from "@/lib/redirect";
import { createClient } from "@/lib/supabase/server";

export const ACTIVE_GROUP_COOKIE = "wedo_group";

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

/** Groups I belong to, oldest first (from the `my_groups` view). */
export const getMyGroups = cache(async (): Promise<MyGroup[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("my_groups").select("*").order("joined_at");
  if (error) throw error;
  return data.map((g) => ({
    id: g.id!,
    name: g.name!,
    inviteCode: g.invite_code!,
    role: g.role as Role,
    displayName: g.display_name!,
    memberCount: g.member_count ?? 0,
    pendingCount: g.pending_count ?? 0,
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
  const supabase = await createClient();
  const [members, pending] = await Promise.all([
    supabase
      .from("group_members")
      .select("user_id, display_name, role")
      .eq("group_id", groupId)
      .order("joined_at"),
    supabase.from("tasks").select("assignee_id").eq("group_id", groupId).is("done_at", null),
  ]);
  if (members.error) throw members.error;
  if (pending.error) throw pending.error;

  const counts = new Map<string, number>();
  for (const t of pending.data) counts.set(t.assignee_id, (counts.get(t.assignee_id) ?? 0) + 1);

  return members.data.map((m) => ({
    userId: m.user_id,
    displayName: m.display_name,
    role: m.role as Role,
    pendingCount: counts.get(m.user_id) ?? 0,
  }));
}

/**
 * Where to go right after signing in: `next`, except that someone without a
 * group goes straight to /empezar instead of bouncing through the tabs.
 */
export async function pathAfterLogin(next: unknown): Promise<string> {
  const path = safeNextPath(next);
  if (path.startsWith("/empezar")) return path;
  return (await getMyGroups()).length > 0 ? path : "/empezar";
}
