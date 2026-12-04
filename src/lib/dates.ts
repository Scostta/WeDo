import { differenceInCalendarDays, parseISO } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";

/** The app's time zone (CLAUDE.md). Dates are stored as timestamptz. */
export const TIME_ZONE = "Europe/Madrid";

const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]; // ISO 1..7
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** Calendar days from `now` to `date`, counted in the app's time zone. */
export function daysFromToday(date: Date, now: Date, tz = TIME_ZONE): number {
  const day = (d: Date) => parseISO(formatInTimeZone(d, tz, "yyyy-MM-dd"));
  return differenceInCalendarDays(day(date), day(now));
}

/**
 * Short label for a due date, as in the design: «Ayer 20:00», «Hoy 18:30»,
 * «Mañana 09:00», «Sáb 10:00» (this coming week), «Lun 7», «7 ene 2027».
 * All-day tasks have no time.
 */
export function formatWhen(dueAt: string | Date, allDay: boolean, now: Date, tz = TIME_ZONE): string {
  const due = typeof dueAt === "string" ? new Date(dueAt) : dueAt;
  const diff = daysFromToday(due, now, tz);
  const weekday = WEEKDAYS[Number(formatInTimeZone(due, tz, "i")) - 1];
  const dayOfMonth = formatInTimeZone(due, tz, "d");

  let day: string;
  if (diff === 0) day = "Hoy";
  else if (diff === 1) day = "Mañana";
  else if (diff === -1) day = "Ayer";
  else if (diff > 1 && diff < 7) day = `${weekday}`;
  else if (Math.abs(diff) <= 31) day = `${weekday} ${dayOfMonth}`;
  else {
    const month = MONTHS[Number(formatInTimeZone(due, tz, "M")) - 1];
    const sameYear = formatInTimeZone(due, tz, "yyyy") === formatInTimeZone(now, tz, "yyyy");
    day = `${dayOfMonth} ${month}${sameYear ? "" : ` ${formatInTimeZone(due, tz, "yyyy")}`}`;
  }

  return allDay ? day : `${day} ${formatInTimeZone(due, tz, "HH:mm")}`;
}

/**
 * A task is overdue when it isn't done and its due time has passed
 * (CLAUDE.md). An all-day task stays on time until its day is over.
 */
export function isOverdue(
  task: { doneAt: string | null; dueAt: string | null; allDay: boolean },
  now: Date,
  tz = TIME_ZONE,
): boolean {
  if (task.doneAt || !task.dueAt) return false;
  const due = new Date(task.dueAt);
  return task.allDay ? daysFromToday(due, now, tz) < 0 : due.getTime() < now.getTime();
}
