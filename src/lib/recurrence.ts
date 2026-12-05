import { addDays, addMonths, getDaysInMonth } from "date-fns";
import { fromZonedTime, toZonedTime } from "date-fns-tz";
import { TIME_ZONE } from "@/lib/dates";

export const REPEAT_RULES = ["daily", "weekly", "monthly"] as const;
export type RepeatRule = (typeof REPEAT_RULES)[number];

/**
 * Each cycle is counted from the given date. Monthly: `dayOfMonth` (when the
 * given date was clamped, e.g. 28 Feb for «every 31st») puts it back, so months
 * don't drift (31 Jan → 28 Feb → 31 Mar).
 */
function cycle(wallClock: Date, rule: RepeatRule, n: number, dayOfMonth?: number): Date {
  if (rule === "daily") return addDays(wallClock, n);
  if (rule === "weekly") return addDays(wallClock, 7 * n);
  const next = addMonths(wallClock, n);
  if (dayOfMonth) next.setDate(Math.min(dayOfMonth, getDaysInMonth(next)));
  return next;
}

/**
 * The day of the month a monthly task really repeats on, from this occurrence
 * and the one before it: 28 Feb after 31 Jan → 31. Undefined when there's
 * nothing to restore (the day wasn't clamped to the end of a shorter month).
 */
export function monthlyDay(dueAt: string, previousDueAt: string | null, tz = TIME_ZONE): number | undefined {
  if (!previousDueAt) return undefined;
  const due = toZonedTime(new Date(dueAt), tz);
  const previous = toZonedTime(new Date(previousDueAt), tz).getDate();
  const clamped = due.getDate() === getDaysInMonth(due) && previous > due.getDate();
  return clamped ? previous : undefined;
}

/**
 * Due date of the next occurrence of a repeating task. Works on the wall-clock
 * time in the app's time zone, so «21:00» stays 21:00 across summer time.
 * Missed cycles are skipped: the result is always after `now`, so a task that
 * was completed late doesn't spawn one that is already overdue.
 * Without a due date, the next one has none either.
 */
export function nextDueAt(
  dueAt: string | null,
  rule: RepeatRule,
  now: Date,
  { tz = TIME_ZONE, dayOfMonth }: { tz?: string; dayOfMonth?: number } = {},
): string | null {
  if (!dueAt) return null;
  const wallClock = toZonedTime(new Date(dueAt), tz);
  for (let n = 1; n < 10_000; n++) {
    const next = fromZonedTime(cycle(wallClock, rule, n, dayOfMonth), tz);
    if (next.getTime() > now.getTime()) return next.toISOString();
  }
  return null;
}
