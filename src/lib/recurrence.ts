import { addDays, addMonths } from "date-fns";
import { fromZonedTime, toZonedTime } from "date-fns-tz";
import { TIME_ZONE } from "@/lib/dates";

export const REPEAT_RULES = ["daily", "weekly", "monthly"] as const;
export type RepeatRule = (typeof REPEAT_RULES)[number];

/** Each cycle is counted from the original date, so months don't drift (31 Jan → 28 Feb → 31 Mar). */
function cycle(wallClock: Date, rule: RepeatRule, n: number): Date {
  if (rule === "daily") return addDays(wallClock, n);
  if (rule === "weekly") return addDays(wallClock, 7 * n);
  return addMonths(wallClock, n);
}

/**
 * Due date of the next occurrence of a repeating task. Works on the wall-clock
 * time in the app's time zone, so «21:00» stays 21:00 across summer time.
 * Missed cycles are skipped: the result is always after `now`, so a task that
 * was completed late doesn't spawn one that is already overdue.
 * Without a due date, the next one has none either.
 */
export function nextDueAt(dueAt: string | null, rule: RepeatRule, now: Date, tz = TIME_ZONE): string | null {
  if (!dueAt) return null;
  const wallClock = toZonedTime(new Date(dueAt), tz);
  for (let n = 1; n < 10_000; n++) {
    const next = fromZonedTime(cycle(wallClock, rule, n), tz);
    if (next.getTime() > now.getTime()) return next.toISOString();
  }
  return null;
}
