import { sendNotification, setVapidDetails } from "web-push";
import { anyOf } from "@/lib/pb/filter";
import { toAppNotification } from "@/lib/inbox";
import { fromPbDate, fromPbMinutes } from "@/lib/pb/convert";
import { createServiceClient } from "@/lib/pb/server";
import type {
  MemberRecord,
  NotificationRecord,
  PrefsRecord,
  PushSubscriptionRecord,
  TaskRecord,
} from "@/lib/pb/types";
import { deliverPushes, type Pending, type Prefs } from "./deliver";
import { planTick, type TickTask } from "./plan";

function vapid() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) throw new Error("Faltan las claves VAPID (ver .env.example).");
  setVapidDetails(subject, publicKey, privateKey);
}

const DAY = 24 * 60 * 60 * 1000;

/** Creates the reminders and digests that are due now (idempotent: see plan.ts). */
async function createDue(now: Date) {
  const db = createServiceClient();
  // Pending tasks with a date: reminders look up to a week ahead, the digest at today's and overdue ones.
  const tasks = await db.collection("tasks").getFullList<TaskRecord>({
    filter: db.filter('done_at = "" && due_at != "" && due_at <= {:to}', { to: new Date(now.getTime() + 8 * DAY) }),
    fields: "id,group,title,assignee,created_by,due_at,all_day,remind_minutes,done_at",
  });
  if (tasks.length === 0) return { reminders: 0, digests: 0 };

  const groups = [...new Set(tasks.map((t) => t.group))];
  const [members, prefs, existing] = await Promise.all([
    // Only people who have taken their place: a free participant would find a pile of old reminders.
    db
      .collection("group_members")
      .getFullList<MemberRecord>({ filter: `(${anyOf(db, groups)}) && joined_at != ""`, fields: "group,user" }),
    db.collection("notification_prefs").getFullList<PrefsRecord>({ filter: "daily_digest = false", fields: "user" }),
    db.collection("notifications").getFullList<Pick<NotificationRecord, "dedupe_key">>({
      filter: db.filter('dedupe_key != "" && created >= {:since}', { since: new Date(now.getTime() - 9 * DAY) }),
      fields: "dedupe_key",
    }),
  ]);
  const memberships = new Set(members.map((m) => `${m.group}:${m.user}`));

  const planned = planTick({
    now,
    tasks: tasks.map(
      (t): TickTask => ({
        id: t.id,
        group: t.group,
        title: t.title,
        assignee: t.assignee || null,
        createdBy: t.created_by || null,
        dueAt: fromPbDate(t.due_at),
        allDay: t.all_day,
        remindMinutes: fromPbMinutes(t.remind_minutes),
        doneAt: fromPbDate(t.done_at),
      }),
    ),
    isMember: (group, user) => memberships.has(`${group}:${user}`),
    digestOff: new Set(prefs.map((p) => p.user)),
    existing: new Set(existing.map((n) => n.dedupe_key)),
  });

  const result = { reminders: 0, digests: 0 };
  for (const n of planned) {
    try {
      await db.collection("notifications").create({
        user: n.user,
        group: n.group ?? "",
        type: n.type,
        task: n.task ?? "",
        payload: n.payload,
        dedupe_key: n.dedupeKey,
      });
      if (n.type === "reminder") result.reminders++;
      else result.digests++;
    } catch {
      // Unique dedupe key: another run created it first.
    }
  }
  return result;
}

/**
 * One run of the every-minute clock: create due reminders and digests and
 * deliver pending push notifications.
 */
export async function runTick(now = new Date()) {
  const created = await createDue(now);
  vapid();
  const db = createServiceClient();

  const pushes = await deliverPushes({
    now,
    pending: async () => {
      const { items } = await db.collection("notifications").getList<NotificationRecord>(1, 500, {
        filter: db.filter('pushed_at = "" && created >= {:since}', { since: new Date(now.getTime() - 2 * DAY) }),
        sort: "created",
        skipTotal: true,
      });
      const users = [...new Set(items.map((n) => n.user))];
      if (users.length === 0) return [];
      const ofUsers = anyOf(db, users, "user");
      const reminded = [...new Set(items.filter((n) => n.type === "reminder" && n.task).map((n) => n.task))];
      const [prefs, subs, doneTasks] = await Promise.all([
        db.collection("notification_prefs").getFullList<PrefsRecord>({ filter: ofUsers }),
        db.collection("push_subscriptions").getFullList<PushSubscriptionRecord>({ filter: ofUsers }),
        reminded.length
          ? db
              .collection("tasks")
              .getFullList<Pick<TaskRecord, "id">>({ filter: `(${anyOf(db, reminded, "id")}) && done_at != ""`, fields: "id" })
          : Promise.resolve([]),
      ]);
      const done = new Set(doneTasks.map((t) => t.id));

      return items.map((n): Pending => {
        const p = prefs.find((x) => x.user === n.user);
        return {
          ...toAppNotification(n),
          userId: n.user,
          taskDone: done.has(n.task),
          prefs: p
            ? ({
                on_assign: p.on_assign,
                on_remind: p.on_remind,
                on_done: p.on_done,
                on_comment: p.on_comment,
                daily_digest: p.daily_digest,
                on_rewards: p.on_rewards,
                quiet_from: p.quiet_from || null,
                quiet_to: p.quiet_to || null,
              } satisfies Prefs)
            : null,
          subscriptions: subs
            .filter((s) => s.user === n.user)
            .map((s) => ({ endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth })),
        };
      });
    },
    markHandled: async (ids) => {
      const at = now.toISOString();
      // A batch holds at most 100 requests (pb_migrations: settings.batch).
      for (let i = 0; i < ids.length; i += 100) {
        const batch = db.createBatch();
        for (const id of ids.slice(i, i + 100)) batch.collection("notifications").update(id, { pushed_at: at });
        await batch.send();
      }
    },
    removeSubscriptions: async (endpoints) => {
      const gone = await db
        .collection("push_subscriptions")
        .getFullList<PushSubscriptionRecord>({ filter: anyOf(db, endpoints, "endpoint"), fields: "id" });
      for (const s of gone) await db.collection("push_subscriptions").delete(s.id);
    },
    send: async (sub, payload) => {
      await sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, {
        TTL: 60 * 60,
        // A push service that hangs must not hold up the whole run.
        timeout: 10_000,
      });
    },
  });

  return { ...created, ...pushes };
}
