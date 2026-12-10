import type { CategoryColor } from "@/lib/colors";
import { isOverdue } from "@/lib/dates";

export type BoardTask = {
  id: string;
  title: string;
  /** null: unassigned («Sin asignar»). */
  assigneeId: string | null;
  categoryId: string | null;
  dueAt: string | null;
  allDay: boolean;
  doneAt: string | null;
  stepsDone: number;
  stepsTotal: number;
  /** 1, 3 or 5. */
  points: number;
};

export type BoardCategory = { id: string; name: string; color: CategoryColor };

export type Filters = {
  /** "all", "me", UNASSIGNED («Sin asignar») or another member's user id. */
  person: string;
  /** "all" or a category id. */
  category: string;
  status: "all" | "pending" | "done";
};

/** Person filter value for unassigned tasks. */
export const UNASSIGNED = "none";

export const DEFAULT_FILTERS: Filters = { person: "all", category: "all", status: "all" };

/** Section key for tasks without category (also the drop target value). */
export const NO_CATEGORY = "none";

export type Section =
  | { kind: "overdue"; key: "overdue"; pending: BoardTask[]; done: [] }
  | { kind: "category"; key: string; category: BoardCategory; pending: BoardTask[]; done: BoardTask[] }
  | { kind: "none"; key: typeof NO_CATEGORY; pending: BoardTask[]; done: BoardTask[] };

/** Earliest due first, undated last, then by title. */
function byDue(a: BoardTask, b: BoardTask) {
  if (a.dueAt && b.dueAt && a.dueAt !== b.dueAt) return a.dueAt < b.dueAt ? -1 : 1;
  if (!a.dueAt !== !b.dueAt) return a.dueAt ? -1 : 1;
  return a.title.localeCompare(b.title, "es");
}

/** Most recently done first. */
function byDone(a: BoardTask, b: BoardTask) {
  return (b.doneAt ?? "").localeCompare(a.doneAt ?? "");
}

export function matchesFilters(task: BoardTask, filters: Filters, me: string): boolean {
  const person = filters.person === "me" ? me : filters.person === UNASSIGNED ? null : filters.person;
  if (person !== "all" && task.assigneeId !== person) return false;
  if (filters.category !== "all" && task.categoryId !== filters.category) return false;
  if (filters.status === "pending" && task.doneAt) return false;
  if (filters.status === "done" && !task.doneAt) return false;
  return true;
}

/**
 * The task list: an «Vencidas» block first (out of their category), then one
 * section per category in order, then «Sin categoría». Each section splits
 * pending (by due date) from done (folded in the UI). Empty sections are kept,
 * so they can be shown as drop targets while dragging.
 */
export function buildSections(
  tasks: BoardTask[],
  categories: BoardCategory[],
  filters: Filters,
  me: string,
  now: Date,
): Section[] {
  const visible = tasks.filter((t) => matchesFilters(t, filters, me));
  const overdue = visible.filter((t) => isOverdue(t, now)).sort(byDue);
  const overdueIds = new Set(overdue.map((t) => t.id));
  const rest = visible.filter((t) => !overdueIds.has(t.id));
  const known = new Set(categories.map((c) => c.id));

  const split = (list: BoardTask[]) => ({
    pending: list.filter((t) => !t.doneAt).sort(byDue),
    done: list.filter((t) => t.doneAt).sort(byDone),
  });

  const sections: Section[] = [];
  if (overdue.length > 0) sections.push({ kind: "overdue", key: "overdue", pending: overdue, done: [] });

  for (const category of categories) {
    if (filters.category !== "all" && filters.category !== category.id) continue;
    sections.push({
      kind: "category",
      key: category.id,
      category,
      ...split(rest.filter((t) => t.categoryId === category.id)),
    });
  }

  if (filters.category === "all") {
    sections.push({
      kind: "none",
      key: NO_CATEGORY,
      ...split(rest.filter((t) => !t.categoryId || !known.has(t.categoryId))),
    });
  }
  return sections;
}

/** Filters shown as removable chips (the person filter only when it's someone else). */
export function activeFilterCount(filters: Filters): number {
  return (
    Number(filters.person !== "all" && filters.person !== "me") +
    Number(filters.category !== "all") +
    Number(filters.status !== "all")
  );
}

/** Tasks per category id: total and done (for the category editor and Grupo › Categorías). */
export function countByCategory(tasks: BoardTask[]) {
  const total: Record<string, number> = {};
  const done: Record<string, number> = {};
  for (const t of tasks) {
    if (!t.categoryId) continue;
    total[t.categoryId] = (total[t.categoryId] ?? 0) + 1;
    if (t.doneAt) done[t.categoryId] = (done[t.categoryId] ?? 0) + 1;
  }
  return { total, done };
}
