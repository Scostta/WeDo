import { describe, expect, it } from "vitest";
import { weeklyInsights, weeklyRecap, type SummaryCategory, type SummaryMember, type SummaryTask } from "@/lib/insights";

// Thursday 3 December 2026, 12:00 in Madrid. Week: Mon 30 Nov – Sun 6 Dec.
const now = new Date("2026-12-03T11:00:00Z");
const MONDAY = "2026-11-30";

const members: SummaryMember[] = [
  { userId: "p", displayName: "Patricia" },
  { userId: "m", displayName: "Marcos" },
  { userId: "l", displayName: "Lucía" },
];
const categories: SummaryCategory[] = [
  { id: "compra", name: "Compra", color: "amber" },
  { id: "papeleo", name: "Papeleo", color: "indigo" },
];

let n = 0;
/** A task due at 10:00 Madrid on `day`. */
function task(day: string, extra: Partial<SummaryTask> = {}): SummaryTask {
  n += 1;
  return {
    id: `t${n}`,
    title: `Tarea ${n}`,
    assigneeId: "p",
    categoryId: null,
    dueAt: `${day}T09:00:00.000Z`,
    allDay: false,
    doneAt: null,
    ...extra,
  };
}
const doneOnTime = (day: string, extra: Partial<SummaryTask> = {}) => task(day, { doneAt: `${day}T08:00:00.000Z`, ...extra });

const texts = (list: { segments: { text: string }[] }[]) => list.map((i) => i.segments.map((s) => s.text).join(""));

describe("weeklyRecap", () => {
  it("counts the week (Madrid days), the change vs last week, what's left and days ahead", () => {
    const tasks = [
      doneOnTime("2026-11-30"),
      doneOnTime("2026-12-01", { assigneeId: "m", categoryId: "compra" }),
      task("2026-12-02", { assigneeId: "m" }), // overdue
      task("2026-12-05", { categoryId: "compra" }),
      doneOnTime("2026-11-24"), // last week
      task("2026-12-07"), // next week: not counted
    ];
    const r = weeklyRecap(tasks, members, categories, MONDAY, now);
    expect(r).toMatchObject({ done: 2, total: 4, delta: 1, remaining: 2, overdue: 1, daysAhead: 3 });
    expect(r.byPerson).toEqual([
      { userId: "p", name: "Patricia", done: 1, total: 2 },
      { userId: "m", name: "Marcos", done: 1, total: 2 },
      { userId: "l", name: "Lucía", done: 0, total: 0 },
    ]);
    expect(r.byCategory.map((c) => [c.name, c.done, c.total])).toEqual([
      ["Compra", 1, 2],
      ["Sin categoría", 1, 2],
    ]);
    expect(r.missing.map((t) => t.dueAt?.slice(0, 10))).toEqual(["2026-12-02", "2026-12-05"]);
  });

  it("a task due Sunday 23:30 Madrid (Sunday 22:30 UTC) belongs to this week; Monday 00:30 Madrid does not", () => {
    const sundayNight = task("2026-12-06", { dueAt: "2026-12-06T22:30:00.000Z" });
    const mondayEarly = task("2026-12-06", { dueAt: "2026-12-06T23:30:00.000Z" });
    expect(weeklyRecap([sundayNight, mondayEarly], members, categories, MONDAY, now).total).toBe(1);
  });

  it("past weeks have no days ahead, future weeks have 7", () => {
    expect(weeklyRecap([], members, categories, "2026-11-23", now).daysAhead).toBe(0);
    expect(weeklyRecap([], members, categories, "2026-12-07", now).daysAhead).toBe(7);
  });
});

describe("weeklyInsights", () => {
  const base = { members, categories, monday: MONDAY, now };

  it("someone with 2 overdue tasks has a lot on, and whoever has room is named", () => {
    const open = [
      task("2026-11-28", { assigneeId: "m" }),
      task("2026-12-01", { assigneeId: "m" }),
      task("2026-12-04", { assigneeId: "m" }),
      task("2026-12-04", { assigneeId: "p" }),
      task("2026-12-05", { assigneeId: "p" }),
    ];
    const [insight] = weeklyInsights({ ...base, tasks: [], open });
    expect(texts([insight!])).toEqual(["Marcos va con mucha carga: 3 pendientes, 2 vencidas. Lucía tiene hueco."]);
    expect(insight!.action).toEqual({ kind: "link", label: "Repartir tareas", href: "/tareas?persona=m" });
  });

  it("twice the average pending also counts, but not with tiny numbers", () => {
    const heavy = [1, 2, 3, 4].map(() => task("2026-12-05", { assigneeId: "l" }));
    expect(weeklyInsights({ ...base, tasks: [], open: heavy })[0]?.kind).toBe("overloaded");
    const tiny = [task("2026-12-05", { assigneeId: "l" })];
    expect(weeklyInsights({ ...base, tasks: [], open: tiny })).toEqual([]);
  });

  it("a day with ≥ 1.5× the average gets «Mover alguna» towards the lightest day ahead", () => {
    const tasks = [
      ...[1, 2, 3, 4, 5].map(() => task("2026-12-03")),
      task("2026-12-04"),
      task("2026-12-04"),
      task("2026-12-06"),
    ];
    const insights = weeklyInsights({ ...base, tasks, open: [] });
    expect(texts(insights)).toContain("El jueves concentra 5 tareas. Mover alguna al sábado equilibraría la semana.");
    expect(insights.find((i) => i.kind === "busy_day")!.action).toEqual({
      kind: "link",
      label: "Mover alguna",
      href: "/timeline?semana=2026-11-30&vista=semana",
    });
  });

  it("an even week has no busy day", () => {
    const tasks = ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03"].flatMap((d) => [task(d), task(d)]);
    expect(weeklyInsights({ ...base, tasks, open: [] }).map((i) => i.kind)).not.toContain("busy_day");
  });

  it("a category done ≥ 1 day late on average suggests a reminder 1 day before", () => {
    const tasks = [
      task("2026-11-16", { categoryId: "papeleo", doneAt: "2026-11-18T09:00:00.000Z" }), // 2 days late
      task("2026-11-25", { categoryId: "papeleo", doneAt: "2026-11-26T09:00:00.000Z" }), // 1 day late
    ];
    const [insight] = weeklyInsights({ ...base, tasks, open: [] });
    expect(texts([insight!])).toEqual(["Papeleo se retrasa 2 días de media. Activa un aviso 1 día antes."]);
    expect(insight!.color).toBe("indigo");
    expect(insight!.action).toEqual({ kind: "remind", label: "Activar aviso", categoryId: "papeleo", minutes: 1440 });
  });

  it("all-day tasks done on their day are on time (no delay)", () => {
    const allDay = (day: string, doneAt: string) =>
      task(day, { categoryId: "papeleo", allDay: true, dueAt: `${day}T00:00:00+01:00`, doneAt });
    const tasks = [allDay("2026-11-20", "2026-11-20T20:00:00.000Z"), allDay("2026-11-25", "2026-11-25T21:00:00.000Z")];
    expect(weeklyInsights({ ...base, tasks, open: [] }).map((i) => i.kind)).not.toContain("late_category");
  });

  it("a category on time ≥ 90% in each of the last 3 weeks is a positive insight", () => {
    const tasks = [
      doneOnTime("2026-11-17", { categoryId: "compra" }),
      doneOnTime("2026-11-24", { categoryId: "compra" }),
      doneOnTime("2026-12-01", { categoryId: "compra" }),
      task("2026-12-05", { categoryId: "compra" }), // still ahead: doesn't count yet
    ];
    const [insight] = weeklyInsights({ ...base, tasks, open: [] });
    expect(texts([insight!])).toEqual(["Compra se ha hecho siempre a tiempo las últimas 3 semanas."]);
    expect(insight!.action).toEqual({ kind: "link", label: "Ver tareas", href: "/tareas?categoria=compra" });
  });

  it("not positive if a week has no tasks or one was late", () => {
    const missingWeek = [doneOnTime("2026-11-17", { categoryId: "compra" }), doneOnTime("2026-12-01", { categoryId: "compra" })];
    expect(weeklyInsights({ ...base, tasks: missingWeek, open: [] })).toEqual([]);
    const lateOne = [
      doneOnTime("2026-11-17", { categoryId: "compra" }),
      task("2026-11-24", { categoryId: "compra", doneAt: "2026-11-25T09:00:00.000Z" }),
      doneOnTime("2026-12-01", { categoryId: "compra" }),
    ];
    expect(weeklyInsights({ ...base, tasks: lateOne, open: [] }).map((i) => i.kind)).not.toContain("on_time");
  });

  it("at most 4, in a fixed order, each with an action", () => {
    const tasks = [
      ...[1, 2, 3, 4, 5].map(() => task("2026-12-03")),
      task("2026-11-16", { categoryId: "papeleo", doneAt: "2026-11-18T09:00:00.000Z" }),
      task("2026-11-25", { categoryId: "papeleo", doneAt: "2026-11-27T09:00:00.000Z" }),
      doneOnTime("2026-11-17", { categoryId: "compra" }),
      doneOnTime("2026-11-24", { categoryId: "compra" }),
      doneOnTime("2026-12-01", { categoryId: "compra" }),
    ];
    const open = [task("2026-11-28", { assigneeId: "m" }), task("2026-12-01", { assigneeId: "m" })];
    const insights = weeklyInsights({ ...base, tasks, open });
    expect(insights.map((i) => i.kind)).toEqual(["overloaded", "busy_day", "late_category", "on_time"]);
    expect(insights.every((i) => i.action.label)).toBe(true);
  });
});
