import { sendNotification, setVapidDetails } from "web-push";
import type { AppNotification, NotificationType } from "@/lib/notifications";
import { createAdminClient } from "@/lib/supabase/admin";
import { deliverPushes, type Pending, type Prefs } from "./deliver";

function vapid() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) throw new Error("Faltan las claves VAPID (ver .env.example).");
  setVapidDetails(subject, publicKey, privateKey);
}

/**
 * One run of the every-minute clock: create due reminders and digests
 * (tareas.cron_tick, idempotent) and deliver pending push notifications.
 */
export async function runTick(now = new Date()) {
  const db = createAdminClient();
  const tick = await db.rpc("cron_tick", { p_now: now.toISOString() });
  if (tick.error) throw tick.error;
  vapid();

  const pushes = await deliverPushes({
    now,
    pending: async () => {
      const since = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString();
      const { data, error } = await db
        .from("notifications")
        .select("id, user_id, type, group_id, task_id, payload, read_at, responded_at, created_at")
        .is("pushed_at", null)
        .gte("created_at", since)
        .order("created_at")
        .limit(500);
      if (error) throw error;
      const users = [...new Set(data.map((n) => n.user_id))];
      if (users.length === 0) return [];
      const [prefs, subs] = await Promise.all([
        db.from("notification_prefs").select("*").in("user_id", users),
        db.from("push_subscriptions").select("user_id, endpoint, p256dh, auth").in("user_id", users),
      ]);
      if (prefs.error) throw prefs.error;
      if (subs.error) throw subs.error;

      return data.map(
        (n): Pending => ({
          id: n.id,
          type: n.type as NotificationType,
          groupId: n.group_id,
          taskId: n.task_id,
          payload: n.payload as AppNotification["payload"],
          readAt: n.read_at,
          respondedAt: n.responded_at,
          createdAt: n.created_at,
          userId: n.user_id,
          prefs: (prefs.data.find((p) => p.user_id === n.user_id) as Prefs | undefined) ?? null,
          subscriptions: subs.data.filter((s) => s.user_id === n.user_id),
        }),
      );
    },
    markHandled: async (ids) => {
      const { error } = await db.from("notifications").update({ pushed_at: now.toISOString() }).in("id", ids);
      if (error) throw error;
    },
    removeSubscriptions: async (endpoints) => {
      await db.from("push_subscriptions").delete().in("endpoint", endpoints);
    },
    send: async (sub, payload) => {
      await sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, {
        TTL: 60 * 60,
      });
    },
  });

  return { ...(tick.data as object), ...pushes };
}
