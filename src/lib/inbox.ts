import { cache } from "react";
import { getUser } from "@/lib/auth";
import type { AppNotification, NotificationType } from "@/lib/notifications";
import type { Prefs } from "@/lib/push/deliver";
import { createClient } from "@/lib/supabase/server";

export type Inbox = {
  items: AppNotification[];
  unread: number;
  /** Members of the groups with a pending assignment (for «Reasignar»). */
  members: { groupId: string; userId: string; displayName: string }[];
};

/** My latest notifications for the bell. */
export const getInbox = cache(async (): Promise<Inbox> => {
  const supabase = await createClient();
  const [list, unread] = await Promise.all([
    supabase
      .from("notifications")
      .select("id, type, group_id, task_id, payload, read_at, responded_at, created_at")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
  ]);
  if (list.error) throw list.error;

  const items: AppNotification[] = list.data.map((n) => ({
    id: n.id,
    type: n.type as NotificationType,
    groupId: n.group_id,
    taskId: n.task_id,
    payload: n.payload as AppNotification["payload"],
    readAt: n.read_at,
    respondedAt: n.responded_at,
    createdAt: n.created_at,
  }));

  const groups = [...new Set(items.filter((n) => n.type === "assigned" && !n.respondedAt && n.groupId).map((n) => n.groupId!))];
  const members = groups.length
    ? ((await supabase.from("group_members").select("group_id, user_id, display_name").in("group_id", groups)).data ?? [])
    : [];

  return {
    items,
    unread: unread.count ?? 0,
    members: members.map((m) => ({ groupId: m.group_id, userId: m.user_id, displayName: m.display_name })),
  };
});

export type MyPrefs = Prefs & { default_remind_minutes: number | null };

/** My notification preferences; the defaults until I save something. */
export async function getPrefs(): Promise<MyPrefs> {
  const user = await getUser();
  const supabase = await createClient();
  const { data } = await supabase.from("notification_prefs").select("*").eq("user_id", user.id).maybeSingle();
  return {
    on_assign: data?.on_assign ?? true,
    on_remind: data?.on_remind ?? true,
    on_done: data?.on_done ?? true,
    on_comment: data?.on_comment ?? true,
    daily_digest: data?.daily_digest ?? true,
    default_remind_minutes: data ? data.default_remind_minutes : 30,
    quiet_from: data?.quiet_from?.slice(0, 5) ?? null,
    quiet_to: data?.quiet_to?.slice(0, 5) ?? null,
  };
}
