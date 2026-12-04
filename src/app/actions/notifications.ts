"use server";

import { z } from "zod";
import { getUser } from "@/lib/auth";
import { refreshAllScreens } from "@/lib/revalidate";
import { createClient } from "@/lib/supabase/server";
import { updateTask, type ActionResult } from "./tasks";

const ERROR = "No se ha podido guardar. Vuelve a probar.";
const id = z.uuid();

/** Marks one notification as read (RLS: only mine). */
export async function markRead(notificationId: string): Promise<ActionResult> {
  if (!id.safeParse(notificationId).success) return { error: ERROR };
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", notificationId)
    .is("read_at", null);
  if (error) return { error: ERROR };
  refreshAllScreens();
  return {};
}

/** «Marcar leído»: all my unread notifications. */
export async function markAllRead(): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .is("read_at", null);
  if (error) return { error: ERROR };
  refreshAllScreens();
  return {};
}

/** «Aceptar» on an assignment. */
export async function acceptAssignment(notificationId: string): Promise<ActionResult> {
  if (!id.safeParse(notificationId).success) return { error: ERROR };
  const supabase = await createClient();
  const now = new Date().toISOString();
  const { error } = await supabase
    .from("notifications")
    .update({ responded_at: now, read_at: now })
    .eq("id", notificationId)
    .eq("type", "assigned");
  if (error) return { error: ERROR };
  refreshAllScreens();
  return {};
}

/** «Reasignar» on an assignment: the task goes to someone else (who gets their own notification). */
export async function reassignFromNotification(notificationId: string, assigneeId: string): Promise<ActionResult> {
  const input = z.object({ notificationId: id, assigneeId: id }).safeParse({ notificationId, assigneeId });
  if (!input.success) return { error: ERROR };
  const supabase = await createClient();
  const { data: n } = await supabase
    .from("notifications")
    .select("task_id")
    .eq("id", input.data.notificationId)
    .eq("type", "assigned")
    .single();
  if (!n?.task_id) return { error: "Esa tarea ya no existe." };

  const result = await updateTask(n.task_id, { assigneeId: input.data.assigneeId });
  if (result.error) return result;
  const now = new Date().toISOString();
  await supabase.from("notifications").update({ responded_at: now, read_at: now }).eq("id", input.data.notificationId);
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
    default_remind_minutes: z.number().int().min(0).max(60 * 24 * 7),
    quiet_from: time.nullable(),
    quiet_to: time.nullable(),
  })
  .partial();

export type PrefsPatch = z.input<typeof prefsSchema>;

/** Saves one or more notification preferences (the row is created on first save). */
export async function savePrefs(patch: PrefsPatch): Promise<ActionResult> {
  const input = prefsSchema.safeParse(patch);
  if (!input.success) return { error: ERROR };
  const user = await getUser();
  const supabase = await createClient();
  const { error } = await supabase
    .from("notification_prefs")
    .upsert({ user_id: user.id, ...input.data }, { onConflict: "user_id" });
  if (error) return { error: ERROR };
  refreshAllScreens();
  return {};
}

const subscriptionSchema = z.object({
  endpoint: z.url().startsWith("https://"),
  p256dh: z.string().min(1).max(200),
  auth: z.string().min(1).max(100),
});

/** Stores this device's push subscription for the signed-in person. */
export async function savePushSubscription(sub: z.input<typeof subscriptionSchema>): Promise<ActionResult> {
  const input = subscriptionSchema.safeParse(sub);
  if (!input.success) return { error: "No se han podido activar los avisos." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_push_subscription", {
    p_endpoint: input.data.endpoint,
    p_p256dh: input.data.p256dh,
    p_auth: input.data.auth,
  });
  if (error) return { error: "No se han podido activar los avisos." };
  return {};
}

export async function deletePushSubscription(endpoint: string): Promise<ActionResult> {
  if (!z.url().safeParse(endpoint).success) return { error: ERROR };
  const supabase = await createClient();
  await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  return {};
}
