import { formatInTimeZone } from "date-fns-tz";
import { fromLocalInputs, isOverdue, TIME_ZONE, toLocalInputs } from "@/lib/dates";
import type { AppNotification, NotificationType } from "@/lib/notifications";

/**
 * What the every-minute clock creates: reminders before a task is due and the
 * morning digest. Pure and deterministic; the dedupe keys make it idempotent
 * (one reminder per task/person/due time, one digest per person and day).
 */

export type TickTask = {
  id: string;
  group: string;
  title: string;
  /** null: unassigned (its reminders go to whoever created it). */
  assignee: string | null;
  createdBy: string | null;
  dueAt: string | null;
  allDay: boolean;
  remindMinutes: number | null;
  doneAt: string | null;
};

export type PlannedNotification = {
  user: string;
  group: string | null;
  type: NotificationType;
  task: string | null;
  payload: AppNotification["payload"] & { day?: string };
  dedupeKey: string;
};

const HOUR = 60 * 60 * 1000;
const DIGEST_FROM = "09:00";
const DIGEST_TO = "12:00";
/** All-day tasks have no time: their reminder counts back from 9:00 of that day. */
const ALL_DAY_AT = "09:00";

/** The moment a reminder counts back from. */
export function reminderBase(dueAt: string, allDay: boolean): number {
  return new Date(allDay ? fromLocalInputs(toLocalInputs(dueAt).date, ALL_DAY_AT) : dueAt).getTime();
}

/**
 * Reminders: due within its `remind_minutes`, not yet past by more than an hour
 * (all-day tasks: counted from 9:00 of their day). For assignee and creator.
 */
export function plannedReminders(now: Date, tasks: TickTask[], isMember: (group: string, user: string) => boolean) {
  const out: PlannedNotification[] = [];
  for (const t of tasks) {
    if (t.doneAt || t.remindMinutes === null || !t.dueAt) continue;
    const due = reminderBase(t.dueAt, t.allDay);
    if (due - t.remindMinutes * 60_000 > now.getTime() || due <= now.getTime() - HOUR) continue;
    for (const user of new Set([t.assignee, t.createdBy])) {
      if (!user || !isMember(t.group, user)) continue;
      out.push({
        user,
        group: t.group,
        type: "reminder",
        task: t.id,
        payload: { title: t.title, due_at: t.dueAt, all_day: t.allDay, remind_minutes: t.remindMinutes },
        dedupeKey: `reminder:${t.id}:${user}:${Math.floor(due / 1000)}`,
      });
    }
  }
  return out;
}

/** Morning digest (9:00–12:00 Madrid): today's and overdue pending tasks, for whoever has any and wants it. */
export function plannedDigests(now: Date, tasks: TickTask[], digestOff: Set<string>) {
  const time = formatInTimeZone(now, TIME_ZONE, "HH:mm");
  if (time < DIGEST_FROM || time >= DIGEST_TO) return [];
  const today = formatInTimeZone(now, TIME_ZONE, "yyyy-MM-dd");

  const counts = new Map<string, { today: number; overdue: number }>();
  for (const t of tasks) {
    if (t.doneAt || !t.dueAt || !t.assignee) continue;
    const c = counts.get(t.assignee) ?? { today: 0, overdue: 0 };
    // Each task counts once: one due earlier today is already overdue.
    if (isOverdue(t, now)) c.overdue++;
    else if (formatInTimeZone(new Date(t.dueAt), TIME_ZONE, "yyyy-MM-dd") === today) c.today++;
    counts.set(t.assignee, c);
  }

  const out: PlannedNotification[] = [];
  for (const [user, c] of counts) {
    if (digestOff.has(user) || (c.today === 0 && c.overdue === 0)) continue;
    out.push({
      user,
      group: null,
      type: "daily_digest",
      task: null,
      payload: { today: c.today, overdue: c.overdue, day: today },
      dedupeKey: `digest:${user}:${today}`,
    });
  }
  return out;
}

/** Everything due now that wasn't created before (`existing`: dedupe keys already stored). */
export function planTick(input: {
  now: Date;
  tasks: TickTask[];
  isMember: (group: string, user: string) => boolean;
  digestOff: Set<string>;
  existing: Set<string>;
}): PlannedNotification[] {
  return [
    ...plannedReminders(input.now, input.tasks, input.isMember),
    ...plannedDigests(input.now, input.tasks, input.digestOff),
  ].filter((n) => !input.existing.has(n.dedupeKey));
}
