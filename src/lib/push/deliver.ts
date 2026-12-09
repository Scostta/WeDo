import { pushMessage, type AppNotification, type NotificationType } from "@/lib/notifications";
import { inQuietHours } from "./quiet";

export type Prefs = {
  on_assign: boolean;
  on_remind: boolean;
  on_done: boolean;
  on_comment: boolean;
  daily_digest: boolean;
  on_rewards: boolean;
  quiet_from: string | null;
  quiet_to: string | null;
};

export type Subscription = { endpoint: string; p256dh: string; auth: string };

/** `taskDone`: the task of a reminder was completed in the meantime (no point reminding). */
export type Pending = AppNotification & {
  userId: string;
  prefs: Prefs | null;
  subscriptions: Subscription[];
  taskDone?: boolean;
};

export type DeliverDeps = {
  /** Notifications whose push hasn't been handled yet, with their recipient's prefs and devices. */
  pending: () => Promise<Pending[]>;
  /** Push handled: sent, or skipped (preference off, too old, no devices). */
  markHandled: (ids: string[]) => Promise<void>;
  removeSubscriptions: (endpoints: string[]) => Promise<void>;
  /** Sends one push; throws an error with `statusCode` on failure. */
  send: (subscription: Subscription, payload: string) => Promise<void>;
  now: Date;
};

const PREF: Record<NotificationType, keyof Prefs> = {
  assigned: "on_assign",
  reminder: "on_remind",
  done: "on_done",
  comment: "on_comment",
  daily_digest: "daily_digest",
  reward_redeemed: "on_rewards",
  reward_delivered: "on_rewards",
  reward_price_changed: "on_rewards",
  points_to_confirm: "on_rewards",
};

const MAX_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * Sends pending push notifications. Respects each person's preferences and
 * quiet hours (those wait for the next run after the quiet hours end), drops
 * pushes older than a day, and forgets devices the push service says are gone.
 * Safe to run every minute: what's handled is marked and not sent again.
 */
export async function deliverPushes(deps: DeliverDeps) {
  const handled: string[] = [];
  const gone: string[] = [];
  const result = { sent: 0, skipped: 0, waiting: 0 };

  for (const n of await deps.pending()) {
    const prefs = n.prefs;
    const tooOld = deps.now.getTime() - new Date(n.createdAt).getTime() > MAX_AGE_MS;
    const off = prefs ? prefs[PREF[n.type]] === false : false;
    const stale = n.type === "reminder" && n.taskDone === true;
    if (tooOld || off || stale || n.subscriptions.length === 0) {
      handled.push(n.id);
      result.skipped++;
      continue;
    }
    if (prefs && inQuietHours(deps.now, prefs.quiet_from, prefs.quiet_to)) {
      result.waiting++;
      continue;
    }

    const payload = JSON.stringify(pushMessage(n, deps.now));
    let delivered = false;
    let retry = false;
    for (const sub of n.subscriptions) {
      try {
        await deps.send(sub, payload);
        delivered = true;
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) gone.push(sub.endpoint);
        else retry = true;
      }
    }
    // Try again next minute only if a device failed for a temporary reason and none got it.
    if (delivered || !retry) {
      handled.push(n.id);
      if (delivered) result.sent++;
      else result.skipped++;
    } else {
      result.waiting++;
    }
  }

  if (gone.length) await deps.removeSubscriptions(gone);
  if (handled.length) await deps.markHandled(handled);
  return { ...result, removed: gone.length };
}
