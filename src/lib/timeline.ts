import { addDays, format, isValid, parseISO } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import { fromLocalInputs, TIME_ZONE } from "@/lib/dates";

export const DAY_NAMES = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
export const DAY_LETTERS = ["L", "M", "X", "J", "V", "S", "D"];
const MONTHS_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** "yyyy-MM-dd" that is a real date. */
export function isDay(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && isValid(parseISO(value)) && format(parseISO(value), "yyyy-MM-dd") === value;
}

/** Monday of the week that contains `day`. */
export function weekStart(day: string): string {
  const d = parseISO(day);
  return format(addDays(d, 1 - Number(format(d, "i"))), "yyyy-MM-dd");
}

export function shiftDays(day: string, days: number): string {
  return format(addDays(parseISO(day), days), "yyyy-MM-dd");
}

export function weekDays(monday: string): string[] {
  return Array.from({ length: 7 }, (_, i) => shiftDays(monday, i));
}

/** The week as a timestamptz range in the app's time zone: [Monday 00:00, next Monday 00:00). */
export function weekRange(monday: string, tz = TIME_ZONE): { from: string; to: string } {
  return { from: fromLocalInputs(monday, null, tz), to: fromLocalInputs(shiftDays(monday, 7), null, tz) };
}

/** Calendar day of a timestamp in the app's time zone. */
export function localDay(iso: string, tz = TIME_ZONE): string {
  return formatInTimeZone(new Date(iso), tz, "yyyy-MM-dd");
}

/** «Jueves 3», «Jueves 3 · Hoy». */
export function dayLabel(day: string, today: string): string {
  const d = parseISO(day);
  const name = DAY_NAMES[Number(format(d, "i")) - 1];
  return `${name} ${format(d, "d")}${day === today ? " · Hoy" : ""}`;
}

/** «30 nov – 6 dic», «29 dic – 4 ene». */
export function weekLabel(monday: string): string {
  const short = (day: string) => {
    const d = parseISO(day);
    return `${format(d, "d")} ${MONTHS_SHORT[d.getMonth()]}`;
  };
  return `${short(monday)} – ${short(shiftDays(monday, 6))}`;
}

export type DayItem<T> = { kind: "task"; task: T } | { kind: "now" };

/**
 * The tasks of one day in order: all-day first, then by time. With `now`
 * (only for today), the «AHORA» marker goes before the first timed task that
 * is still ahead, or at the end.
 */
export function dayItems<T extends { dueAt: string; allDay: boolean; title: string }>(
  tasks: T[],
  now: Date | null,
): DayItem<T>[] {
  const sorted = [...tasks].sort((a, b) => {
    if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
    if (a.dueAt !== b.dueAt) return a.dueAt < b.dueAt ? -1 : 1;
    return a.title.localeCompare(b.title, "es");
  });
  const items: DayItem<T>[] = sorted.map((task) => ({ kind: "task", task }));
  if (!now) return items;
  const index = items.findIndex(
    (it) => it.kind === "task" && !it.task.allDay && new Date(it.task.dueAt).getTime() > now.getTime(),
  );
  items.splice(index === -1 ? items.length : index, 0, { kind: "now" });
  return items;
}
