import type { BoardCategory, BoardTask } from "@/lib/board";
import { formatWhen, isOverdue, localDate } from "@/lib/dates";
import { sameName } from "@/lib/participants";
import { fold } from "@/lib/parse/normalize";
import { weekStart } from "@/lib/timeline";

/** Pure helpers of the MCP tools: finding things by name, filtering and shaping tasks. */

export type Named = { id: string; name: string };

export type Match<T> = { ok: true; item: T } | { ok: false; error: string };

/**
 * Finds one by id or by name (no accents or case; a unique start of the name
 * also counts: «pat» → Patricia). Explains when it's ambiguous or unknown.
 */
export function findByName<T extends Named>(list: T[], query: string, what: string): Match<T> {
  const q = query.trim();
  const byId = list.find((x) => x.id === q);
  if (byId) return { ok: true, item: byId };
  const exact = list.filter((x) => sameName(x.name, q));
  if (exact.length === 1) return { ok: true, item: exact[0]! };
  const starts = list.filter((x) => fold(x.name).startsWith(fold(q)));
  if (starts.length === 1) return { ok: true, item: starts[0]! };
  const names = list.map((x) => x.name).join(", ");
  return {
    ok: false,
    error:
      starts.length > 1
        ? `«${q}» could be several ${what}: ${starts.map((x) => x.name).join(", ")}. Say which.`
        : `No ${what} called «${q}». Options: ${names || "none"}.`,
  };
}

/** How Claude says «nobody» (an unassigned task), in either language. */
export const NOBODY = "nobody";

export function isNobody(query: string): boolean {
  return ["nobody", "no one", "none", "unassigned", "nadie", "sin asignar", "ninguno"].includes(fold(query).trim());
}

/**
 * The assignee a tool was given: a member (by name or id), null for «nobody»,
 * or the error to explain.
 */
export function findAssignee<T extends Named>(people: T[], query: string): Match<T | null> {
  if (isNobody(query)) return { ok: true, item: null };
  return findByName(people, query, "people");
}

export type TaskFilter = {
  status: "pending" | "done" | "overdue" | "all";
  /** A user id, NOBODY for unassigned tasks, or null for anyone. */
  assigneeId: string | null;
  when: "any" | "today" | "tomorrow" | "this_week" | "no_date";
  categoryId: string | null;
};

/** Tasks matching the filter, soonest first (no date last). */
export function filterTasks<T extends Pick<BoardTask, "doneAt" | "dueAt" | "allDay" | "assigneeId" | "categoryId">>(
  tasks: T[],
  f: TaskFilter,
  now: Date,
): T[] {
  const today = localDate(now);
  const tomorrow = localDate(now, 1);
  const monday = weekStart(today);
  const sunday = localDate(new Date(`${monday}T12:00:00Z`), 6);
  const day = (t: T) => (t.dueAt ? localDate(new Date(t.dueAt)) : null);

  return tasks
    .filter((t) => {
      if (f.status === "pending" && t.doneAt) return false;
      if (f.status === "done" && !t.doneAt) return false;
      if (f.status === "overdue" && !isOverdue(t, now)) return false;
      if (f.assigneeId === NOBODY ? t.assigneeId !== null : f.assigneeId && t.assigneeId !== f.assigneeId) return false;
      if (f.categoryId && t.categoryId !== f.categoryId) return false;
      const d = day(t);
      if (f.when === "today" && d !== today) return false;
      if (f.when === "tomorrow" && d !== tomorrow) return false;
      if (f.when === "this_week" && (!d || d < monday || d > sunday)) return false;
      if (f.when === "no_date" && d) return false;
      return true;
    })
    .sort((a, b) => (a.dueAt ?? "9999").localeCompare(b.dueAt ?? "9999"));
}

/** A task as the tools return it: readable for Claude, with ids to act on it. */
export function taskView(
  t: Pick<BoardTask, "id" | "title" | "assigneeId" | "categoryId" | "dueAt" | "allDay" | "doneAt" | "points"> &
    Partial<Pick<BoardTask, "stepsDone" | "stepsTotal">>,
  ctx: { name: (userId: string | null) => string; categories: BoardCategory[]; me: string; now: Date },
) {
  return {
    id: t.id,
    title: t.title,
    assignee: t.assigneeId === ctx.me ? `${ctx.name(t.assigneeId)} (me)` : ctx.name(t.assigneeId),
    category: ctx.categories.find((c) => c.id === t.categoryId)?.name ?? null,
    due: t.dueAt ? formatWhen(t.dueAt, t.allDay, ctx.now) : null,
    due_at: t.dueAt,
    all_day: t.dueAt ? t.allDay : undefined,
    done: Boolean(t.doneAt),
    overdue: isOverdue(t, ctx.now),
    points: t.points,
    steps: t.stepsTotal ? `${t.stepsDone ?? 0}/${t.stepsTotal}` : undefined,
  };
}
