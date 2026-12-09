"use server";

import { z } from "zod";
import { getUser } from "@/lib/auth";
import { pbId } from "@/lib/pb/ids";
import { createClient, createServiceClient } from "@/lib/pb/server";
import type { NotificationRecord, PrefsRecord, PushSubscriptionRecord } from "@/lib/pb/types";
import { refreshAllScreens } from "@/lib/revalidate";
import { updateTask, type ActionResult } from "./tasks";

const ERROR = "No se ha podido guardar. Vuelve a probar.";
const id = pbId;

/** Marks one notification as read (API rules: only mine). */
export async function markRead(notificationId: string): Promise<ActionResult> {
  if (!id.safeParse(notificationId).success) return { error: ERROR };
  const pb = await createClient();
  try {
    await pb.collection("notifications").update(notificationId, { read_at: new Date().toISOString() });
  } catch {
    return { error: ERROR };
  }
  refreshAllScreens();
  return {};
}

/** «Marcar leído»: all my unread notifications. */
export async function markAllRead(): Promise<ActionResult> {
  const [user, pb] = await Promise.all([getUser(), createClient()]);
  try {
    const unread = await pb.collection("notifications").getFullList<Pick<NotificationRecord, "id">>({
      filter: pb.filter('user = {:user} && read_at = ""', { user: user.id }),
      fields: "id",
    });
    if (unread.length > 0) {
      const now = new Date().toISOString();
      const batch = pb.createBatch();
      for (const n of unread) batch.collection("notifications").update(n.id, { read_at: now });
      await batch.send();
    }
  } catch {
    return { error: ERROR };
  }
  refreshAllScreens();
  return {};
}

/** «Aceptar» on an assignment. */
export async function acceptAssignment(notificationId: string): Promise<ActionResult> {
  if (!id.safeParse(notificationId).success) return { error: ERROR };
  const pb = await createClient();
  try {
    const n = await pb.collection("notifications").getOne<NotificationRecord>(notificationId);
    if (n.type !== "assigned") return { error: ERROR };
    const now = new Date().toISOString();
    await pb.collection("notifications").update(n.id, { responded_at: now, read_at: now });
  } catch {
    return { error: ERROR };
  }
  refreshAllScreens();
  return {};
}

/** «Ya se lo he dado» on a redemption: delivered (if nobody did it first), and this notice answered. */
export async function deliverFromNotification(notificationId: string): Promise<ActionResult> {
  if (!id.safeParse(notificationId).success) return { error: ERROR };
  const pb = await createClient();
  try {
    const n = await pb.collection("notifications").getOne<NotificationRecord>(notificationId);
    const redemption = (n.payload as { redemptionId?: string } | null)?.redemptionId;
    if (n.type !== "reward_redeemed" || !redemption || !id.safeParse(redemption).success) return { error: ERROR };
    try {
      await pb.send(`/api/wedo/redemptions/${redemption}/deliver`, { method: "POST" });
    } catch (error) {
      // 409: someone else delivered it (or it was cancelled) a moment ago. Nothing left to do.
      if ((error as { status?: number }).status !== 409) throw error;
    }
    const now = new Date().toISOString();
    await pb.collection("notifications").update(n.id, { responded_at: now, read_at: now });
  } catch {
    return { error: "No se ha podido marcar como entregado. Vuelve a probar." };
  }
  refreshAllScreens();
  return {};
}

/** «Confirmar» on a done task: its points go to its assignee (once), and this notice is answered. */
export async function confirmFromNotification(notificationId: string): Promise<ActionResult> {
  if (!id.safeParse(notificationId).success) return { error: ERROR };
  const pb = await createClient();
  try {
    const n = await pb.collection("notifications").getOne<NotificationRecord>(notificationId);
    if (n.type !== "points_to_confirm" || !n.task) return { error: ERROR };
    try {
      await pb.send(`/api/wedo/tasks/${n.task}/confirm`, { method: "POST" });
    } catch (error) {
      // 409: someone else confirmed it a moment ago, or it's pending again. Nothing left to do.
      if ((error as { status?: number }).status !== 409) throw error;
    }
    const now = new Date().toISOString();
    await pb.collection("notifications").update(n.id, { responded_at: now, read_at: now });
  } catch {
    return { error: "No se ha podido confirmar. Vuelve a probar." };
  }
  refreshAllScreens();
  return {};
}

/** «Reasignar» on an assignment: the task goes to someone else (who gets their own notification). */
export async function reassignFromNotification(notificationId: string, assigneeId: string): Promise<ActionResult> {
  const input = z.object({ notificationId: id, assigneeId: id }).safeParse({ notificationId, assigneeId });
  if (!input.success) return { error: ERROR };
  const pb = await createClient();
  let n: NotificationRecord;
  try {
    n = await pb.collection("notifications").getOne<NotificationRecord>(input.data.notificationId);
  } catch {
    return { error: "Esa tarea ya no existe." };
  }
  if (n.type !== "assigned" || !n.task) return { error: "Esa tarea ya no existe." };

  const result = await updateTask(n.task, { assigneeId: input.data.assigneeId });
  if (result.error) return result;
  const now = new Date().toISOString();
  await pb
    .collection("notifications")
    .update(n.id, { responded_at: now, read_at: now })
    .catch(() => {});
  refreshAllScreens();
  return {};
}

const time = z.string().regex(/^\d{2}:\d{2}$/);
const prefsSchema = z
  .object({
    on_assign: z.boolean(),
    on_remind: z.boolean(),
    on_done: z.boolean(),
    on_comment: z.boolean(),
    daily_digest: z.boolean(),
    on_rewards: z.boolean(),
    default_remind_minutes: z.number().int().min(0).max(60 * 24 * 7).nullable(),
    quiet_from: time.nullable(),
    quiet_to: time.nullable(),
  })
  .partial();

export type PrefsPatch = z.input<typeof prefsSchema>;

/** The defaults of a person who never saved preferences. */
const DEFAULT_PREFS = {
  on_assign: true,
  on_remind: true,
  on_done: true,
  on_comment: true,
  daily_digest: true,
  on_rewards: true,
  default_remind_minutes: 30,
  quiet_from: "",
  quiet_to: "",
};

/** Saves one or more notification preferences (the record is created on first save). */
export async function savePrefs(patch: PrefsPatch): Promise<ActionResult> {
  const input = prefsSchema.safeParse(patch);
  if (!input.success) return { error: ERROR };
  const p = input.data;
  const body: Record<string, unknown> = { ...p };
  if ("default_remind_minutes" in p) body.default_remind_minutes = p.default_remind_minutes ?? -1;
  if ("quiet_from" in p) body.quiet_from = p.quiet_from ?? "";
  if ("quiet_to" in p) body.quiet_to = p.quiet_to ?? "";

  const [user, pb] = await Promise.all([getUser(), createClient()]);
  try {
    const existing = await pb
      .collection("notification_prefs")
      .getList<PrefsRecord>(1, 1, { filter: pb.filter("user = {:user}", { user: user.id }), skipTotal: true });
    const mine = existing.items[0];
    if (mine) await pb.collection("notification_prefs").update(mine.id, body);
    else await pb.collection("notification_prefs").create({ ...DEFAULT_PREFS, ...body, user: user.id });
  } catch {
    return { error: ERROR };
  }
  refreshAllScreens();
  return {};
}

const subscriptionSchema = z.object({
  endpoint: z.url().startsWith("https://"),
  p256dh: z.string().min(1).max(200),
  auth: z.string().min(1).max(100),
});

/**
 * Stores this device's push subscription for the signed-in person. A device
 * someone else used before (same endpoint) now belongs to me: that needs the
 * service account, since I can't see their subscription.
 */
export async function savePushSubscription(sub: z.input<typeof subscriptionSchema>): Promise<ActionResult> {
  const input = subscriptionSchema.safeParse(sub);
  if (!input.success) return { error: "No se han podido activar los avisos." };
  const user = await getUser();
  const service = createServiceClient();
  try {
    const existing = await service.collection("push_subscriptions").getFullList<PushSubscriptionRecord>({
      filter: service.filter("endpoint = {:endpoint}", { endpoint: input.data.endpoint }),
    });
    for (const s of existing) await service.collection("push_subscriptions").delete(s.id);
    await service.collection("push_subscriptions").create({ user: user.id, ...input.data });
  } catch {
    return { error: "No se han podido activar los avisos." };
  }
  return {};
}

export async function deletePushSubscription(endpoint: string): Promise<ActionResult> {
  if (!z.url().safeParse(endpoint).success) return { error: ERROR };
  const pb = await createClient();
  try {
    const mine = await pb.collection("push_subscriptions").getFullList<PushSubscriptionRecord>({
      filter: pb.filter("endpoint = {:endpoint}", { endpoint }),
    });
    for (const s of mine) await pb.collection("push_subscriptions").delete(s.id);
  } catch {
    // Nothing to undo: the device just keeps its subscription.
  }
  return {};
}
