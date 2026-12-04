import { formatInTimeZone } from "date-fns-tz";
import { TIME_ZONE } from "@/lib/dates";

const minutes = (hhmm: string) => {
  const [h = "0", m = "0"] = hhmm.split(":");
  return Number(h) * 60 + Number(m);
};

/**
 * Whether `now` falls in someone's quiet hours (local time, may cross midnight:
 * 23:00–08:00). Push waits until they end; the bell shows it right away.
 */
export function inQuietHours(now: Date, from: string | null, to: string | null, tz = TIME_ZONE): boolean {
  if (!from || !to) return false;
  const start = minutes(from);
  const end = minutes(to);
  if (start === end) return false;
  const current = minutes(formatInTimeZone(now, tz, "HH:mm"));
  return start < end ? current >= start && current < end : current >= start || current < end;
}
