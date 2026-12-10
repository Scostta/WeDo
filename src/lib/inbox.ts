import { cache } from "react";
import { getUser } from "@/lib/auth";
import { anyOf } from "@/lib/pb/filter";
import type { AppNotification } from "@/lib/notifications";
import { fromPbDate, fromPbMinutes } from "@/lib/pb/convert";
import { createClient } from "@/lib/pb/server";
import { photoUrl } from "@/lib/pb/files";
import type { MemberRecord, NotificationRecord, PrefsRecord, RedemptionRecord, TaskRecord, UserRecord } from "@/lib/pb/types";
import type { Prefs } from "@/lib/push/deliver";

export type Inbox = {
  items: AppNotification[];
  unread: number;
  /** Members of the groups with a pending assignment (for «Reasignar»). */
  members: { groupId: string; userId: string; displayName: string; photo: string | null }[];
};

export function toAppNotification(n: NotificationRecord): AppNotification {
  return {
    id: n.id,
    type: n.type,
    groupId: n.group || null,
    taskId: n.task || null,
    payload: (n.payload ?? {}) as AppNotification["payload"],
    readAt: fromPbDate(n.read_at),
    respondedAt: fromPbDate(n.responded_at),
    createdAt: fromPbDate(n.created)!,
  };
}

/** My latest notifications for the bell. */
export const getInbox = cache(async (): Promise<Inbox> => {
  const [user, pb] = await Promise.all([getUser(), createClient()]);
  const mine = pb.filter("user = {:user}", { user: user.id });
  const [list, unread] = await Promise.all([
    pb.collection("notifications").getList<NotificationRecord>(1, 50, { filter: mine, sort: "-created,-id", skipTotal: true }),
    pb.collection("notifications").getList(1, 1, { filter: `${mine} && read_at = ""`, fields: "id" }),
  ]);

  const items = list.items.map(toAppNotification);

  // Redemptions someone already delivered (or cancelled): no button any more.
  const redemptionIds = [
    ...new Set(items.filter((n) => n.type === "reward_redeemed" && !n.respondedAt).map((n) => n.payload.redemptionId ?? "")),
  ].filter(Boolean);
  if (redemptionIds.length) {
    const redemptions = await pb.collection("reward_redemptions").getFullList<Pick<RedemptionRecord, "id" | "status">>({
      filter: anyOf(pb, redemptionIds, "id"),
      fields: "id,status",
    });
    const status = new Map(redemptions.map((r) => [r.id, r.status]));
    for (const n of items) {
      const s = status.get(n.payload.redemptionId ?? "");
      if (n.type === "reward_redeemed" && s && s !== "pending") n.settled = s;
    }
  }

  // «Confirmar» on a task that's pending again: nothing to confirm.
  const toConfirm = [
    ...new Set(items.filter((n) => n.type === "points_to_confirm" && !n.respondedAt && n.taskId).map((n) => n.taskId!)),
  ];
  if (toConfirm.length) {
    const tasks = await pb
      .collection("tasks")
      .getFullList<Pick<TaskRecord, "id" | "done_at">>({ filter: anyOf(pb, toConfirm, "id"), fields: "id,done_at" });
    const done = new Set(tasks.filter((t) => t.done_at).map((t) => t.id));
    for (const n of items) if (n.type === "points_to_confirm" && n.taskId && !done.has(n.taskId)) n.undone = true;
  }

  const groups = [
    ...new Set(items.filter((n) => n.type === "assigned" && !n.respondedAt && n.groupId).map((n) => n.groupId!)),
  ];
  const members = groups.length
    ? await pb.collection("group_members").getFullList<MemberRecord & { expand?: { user?: UserRecord } }>({
        filter: anyOf(pb, groups),
        expand: "user",
        fields: "group,user,display_name,expand.user.avatar",
      })
    : [];

  return {
    items,
    unread: unread.totalItems,
    members: members.map((m) => ({
      groupId: m.group,
      userId: m.user,
      displayName: m.display_name,
      photo: photoUrl(m.user, m.expand?.user?.avatar),
    })),
  };
});

export type MyPrefs = Prefs & { default_remind_minutes: number | null };

/** Preferences as the app uses them (null: nothing set). */
export function toPrefs(p: PrefsRecord | undefined): MyPrefs {
  return {
    on_assign: p?.on_assign ?? true,
    on_remind: p?.on_remind ?? true,
    on_done: p?.on_done ?? true,
    on_comment: p?.on_comment ?? true,
    daily_digest: p?.daily_digest ?? true,
    on_rewards: p?.on_rewards ?? true,
    default_remind_minutes: p ? fromPbMinutes(p.default_remind_minutes) : 30,
    quiet_from: p?.quiet_from || null,
    quiet_to: p?.quiet_to || null,
  };
}

/** My notification preferences; the defaults until I save something. */
export async function getPrefs(): Promise<MyPrefs> {
  const [user, pb] = await Promise.all([getUser(), createClient()]);
  const { items } = await pb
    .collection("notification_prefs")
    .getList<PrefsRecord>(1, 1, { filter: pb.filter("user = {:user}", { user: user.id }), skipTotal: true });
  return toPrefs(items[0]);
}
