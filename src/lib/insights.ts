import { differenceInCalendarDays, format, parseISO } from "date-fns";
import type { CategoryColor } from "@/lib/colors";
import { isOverdue } from "@/lib/dates";
import type { Segment } from "@/lib/notifications";
import { DAY_NAMES, localDay, shiftDays, weekDays } from "@/lib/timeline";

export type SummaryTask = {
  id: string;
  title: string;
  /** null: unassigned. */
  assigneeId: string | null;
  categoryId: string | null;
  dueAt: string | null;
  allDay: boolean;
  doneAt: string | null;
};
export type SummaryMember = { userId: string; displayName: string };
export type SummaryCategory = { id: string; name: string; color: CategoryColor };

const inWeek = (t: SummaryTask, monday: string) => {
  if (!t.dueAt) return false;
  const day = localDay(t.dueAt);
  return day >= monday && day <= shiftDays(monday, 6);
};

// ---------------------------------------------------------------------------
// Weekly recap
// ---------------------------------------------------------------------------

export type Recap = {
  done: number;
  total: number;
  /** Done this week minus done the previous week. */
  delta: number;
  remaining: number;
  overdue: number;
  /** Days of the week still ahead (0 for past weeks, 7 for future ones). */
  daysAhead: number;
  byPerson: { userId: string; name: string; done: number; total: number }[];
  byCategory: { id: string | null; name: string; color: CategoryColor | null; done: number; total: number }[];
  /** Pending tasks of the week: overdue first, then by due date. */
  missing: SummaryTask[];
};

/** Monday-to-Sunday recap (Madrid days) from the tasks due in and around that week. */
export function weeklyRecap(
  tasks: SummaryTask[],
  members: SummaryMember[],
  categories: SummaryCategory[],
  monday: string,
  now: Date,
): Recap {
  const week = tasks.filter((t) => inWeek(t, monday));
  const previous = tasks.filter((t) => inWeek(t, shiftDays(monday, -7)));
  const done = week.filter((t) => t.doneAt).length;
  const today = localDay(now.toISOString());
  const sunday = shiftDays(monday, 6);
  const daysAhead = today < monday ? 7 : today > sunday ? 0 : differenceInCalendarDays(parseISO(sunday), parseISO(today));

  const count = (list: SummaryTask[]) => ({ done: list.filter((t) => t.doneAt).length, total: list.length });
  const known = new Set(categories.map((c) => c.id));
  const uncategorized = week.filter((t) => !t.categoryId || !known.has(t.categoryId));

  return {
    done,
    total: week.length,
    delta: done - previous.filter((t) => t.doneAt).length,
    remaining: week.length - done,
    overdue: week.filter((t) => isOverdue(t, now)).length,
    daysAhead,
    byPerson: members.map((m) => ({
      userId: m.userId,
      name: m.displayName,
      ...count(week.filter((t) => t.assigneeId === m.userId)),
    })),
    byCategory: [
      ...categories
        .map((c) => ({ id: c.id, name: c.name, color: c.color, ...count(week.filter((t) => t.categoryId === c.id)) }))
        .filter((c) => c.total > 0),
      ...(uncategorized.length ? [{ id: null, name: "Sin categoría", color: null, ...count(uncategorized) }] : []),
    ],
    missing: week
      .filter((t) => !t.doneAt)
      .sort((a, b) => {
        const lateA = isOverdue(a, now);
        const lateB = isOverdue(b, now);
        if (lateA !== lateB) return lateA ? -1 : 1;
        return (a.dueAt ?? "").localeCompare(b.dueAt ?? "");
      }),
  };
}

// ---------------------------------------------------------------------------
// Insights (rules from CLAUDE.md, no AI)
// ---------------------------------------------------------------------------

export type InsightAction = { kind: "link"; label: string; href: string } | { kind: "remind"; label: string; categoryId: string; minutes: number };

export type Insight = {
  kind: "overloaded" | "busy_day" | "late_category" | "on_time";
  segments: Segment[];
  /** Category color for category insights. */
  color: CategoryColor | null;
  action: InsightAction;
};

/** «el sábado» etc. */
const dayName = (day: string) => DAY_NAMES[Number(format(parseISO(day), "i")) - 1]!.toLowerCase();

/** Whether a done task was done on time (all-day: by the end of its day). */
function onTime(t: SummaryTask): boolean {
  if (!t.doneAt || !t.dueAt) return false;
  return t.allDay ? localDay(t.doneAt) <= localDay(t.dueAt) : t.doneAt <= t.dueAt;
}

/** Days late (0 if on time). All-day tasks count calendar days. */
function delayDays(t: SummaryTask): number {
  if (!t.doneAt || !t.dueAt) return 0;
  if (t.allDay) return Math.max(0, differenceInCalendarDays(parseISO(localDay(t.doneAt)), parseISO(localDay(t.dueAt))));
  return Math.max(0, (new Date(t.doneAt).getTime() - new Date(t.dueAt).getTime()) / 86_400_000);
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Up to 4 insights for the current week, each with its action:
 *  1. someone with ≥ 2 overdue, or twice the average pending → «Repartir»;
 *  2. a day with ≥ 1.5× the week's average tasks (and at least 3) → «Mover alguna»;
 *  3. a category done on average ≥ 1 day late (last 4 weeks) → suggest a reminder 1 day before;
 *  4. a category done on time ≥ 90% in each of the last 3 weeks → positive.
 * `tasks` must cover the 3 weeks before `monday` as well; `open` are all the
 * group's pending tasks (any date), for the load rule.
 */
export function weeklyInsights(input: {
  tasks: SummaryTask[];
  open: SummaryTask[];
  members: SummaryMember[];
  categories: SummaryCategory[];
  monday: string;
  now: Date;
}): Insight[] {
  const { tasks, open, members, categories, monday, now } = input;
  const out: Insight[] = [];

  // 1. Overloaded person.
  if (members.length > 1) {
    const load = members.map((m) => {
      const mine = open.filter((t) => t.assigneeId === m.userId && !t.doneAt);
      return { ...m, pending: mine.length, overdue: mine.filter((t) => isOverdue(t, now)).length };
    });
    const average = load.reduce((sum, m) => sum + m.pending, 0) / load.length;
    const heavy = load
      .filter((m) => m.overdue >= 2 || (m.pending >= 3 && m.pending >= 2 * average))
      .sort((a, b) => b.overdue - a.overdue || b.pending - a.pending)[0];
    if (heavy) {
      const room = load
        .filter((m) => m.userId !== heavy.userId && m.pending * 2 <= heavy.pending)
        .sort((a, b) => a.pending - b.pending)[0];
      const overdueText = heavy.overdue ? `, ${heavy.overdue === 1 ? "una ya vencida" : `${heavy.overdue} vencidas`}` : "";
      out.push({
        kind: "overloaded",
        color: null,
        segments: [
          { text: `${heavy.displayName} va con mucha carga`, strong: true },
          { text: `: ${plural(heavy.pending, "pendiente", "pendientes")}${overdueText}.${room ? ` ${room.displayName} tiene hueco.` : ""}` },
        ],
        action: { kind: "link", label: "Repartir tareas", href: `/tareas?persona=${heavy.userId}` },
      });
    }
  }

  // 2. Busiest day of the week.
  const days = weekDays(monday);
  const perDay = days.map((day) => ({ day, count: tasks.filter((t) => t.dueAt && localDay(t.dueAt) === day).length }));
  const total = perDay.reduce((sum, d) => sum + d.count, 0);
  const busiest = [...perDay].sort((a, b) => b.count - a.count)[0]!;
  if (busiest.count >= 3 && busiest.count >= 1.5 * (total / 7)) {
    const today = localDay(now.toISOString());
    const lightest = perDay
      .filter((d) => d.day !== busiest.day && d.day >= today && d.count < busiest.count - 1)
      .sort((a, b) => a.count - b.count || a.day.localeCompare(b.day))[0];
    const name = dayName(busiest.day);
    out.push({
      kind: "busy_day",
      color: null,
      segments: [
        { text: `El ${name}`, strong: true },
        { text: ` concentra ${busiest.count} tareas.${lightest ? ` Mover alguna al ${dayName(lightest.day)} equilibraría la semana.` : ""}` },
      ],
      action: { kind: "link", label: "Mover alguna", href: `/timeline?semana=${monday}&vista=semana` },
    });
  }

  // 3. Category that is usually late (done tasks due in the last 4 weeks).
  const since = shiftDays(monday, -21);
  const lastWeeks = tasks.filter((t) => t.dueAt && t.doneAt && localDay(t.dueAt) >= since && localDay(t.dueAt) <= shiftDays(monday, 6));
  const late = categories
    .map((c) => {
      const done = lastWeeks.filter((t) => t.categoryId === c.id);
      const avg = done.length ? done.reduce((sum, t) => sum + delayDays(t), 0) / done.length : 0;
      return { ...c, count: done.length, avg };
    })
    .filter((c) => c.count >= 2 && c.avg >= 1)
    .sort((a, b) => b.avg - a.avg)[0];
  if (late) {
    const days = Math.round(late.avg);
    out.push({
      kind: "late_category",
      color: late.color,
      segments: [
        { text: late.name, strong: true },
        { text: ` se retrasa ${plural(days, "día", "días")} de media. Activa un aviso 1 día antes.` },
      ],
      action: { kind: "remind", label: "Activar aviso", categoryId: late.id, minutes: 1440 },
    });
  }

  // 4. Category always on time (≥ 90% in each of the last 3 weeks, with tasks every week).
  const due = (t: SummaryTask) => t.dueAt && (t.doneAt || isOverdue(t, now));
  const steady = categories
    .map((c) => {
      const weeks = [-14, -7, 0].map((offset) => {
        const start = shiftDays(monday, offset);
        const list = tasks.filter((t) => t.categoryId === c.id && due(t) && inWeek(t, start));
        return { total: list.length, onTime: list.filter(onTime).length };
      });
      return { ...c, weeks, total: weeks.reduce((sum, w) => sum + w.total, 0) };
    })
    .filter((c) => c.weeks.every((w) => w.total > 0 && w.onTime / w.total >= 0.9))
    .sort((a, b) => b.total - a.total)[0];
  if (steady) {
    out.push({
      kind: "on_time",
      color: steady.color,
      segments: [{ text: steady.name, strong: true }, { text: " se ha hecho siempre a tiempo las últimas 3 semanas." }],
      action: { kind: "link", label: "Ver tareas", href: `/tareas?categoria=${steady.id}` },
    });
  }

  return out.slice(0, 4);
}
