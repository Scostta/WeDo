import { describe, expect, it } from "vitest";
import { filterTasks, findAssignee, findByName, NOBODY, taskView } from "./format";

// Thursday 3 December 2026, 12:00 in Madrid.
const NOW = new Date("2026-12-03T11:00:00Z");

const people = [
  { id: "u-pat", name: "Patricia" },
  { id: "u-pab", name: "Pablo" },
  { id: "u-luc", name: "Lucía" },
];

describe("finding by name", () => {
  it("by id, exact name without accents, or a unique start", () => {
    expect(findByName(people, "u-luc", "people")).toMatchObject({ ok: true, item: { name: "Lucía" } });
    expect(findByName(people, "lucia", "people")).toMatchObject({ ok: true, item: { id: "u-luc" } });
    expect(findByName(people, "PATRI", "people")).toMatchObject({ ok: true, item: { id: "u-pat" } });
  });

  it("explains ambiguous or unknown names", () => {
    expect(findByName(people, "pa", "people")).toEqual({
      ok: false,
      error: "«pa» could be several people: Patricia, Pablo. Say which.",
    });
    expect(findByName(people, "Marcos", "people")).toEqual({
      ok: false,
      error: "No people called «Marcos». Options: Patricia, Pablo, Lucía.",
    });
  });

  it("an assignee can also be nobody, in English or Spanish", () => {
    for (const q of ["nobody", "Nadie", "sin asignar", "unassigned"]) expect(findAssignee(people, q)).toEqual({ ok: true, item: null });
    expect(findAssignee(people, "pablo")).toMatchObject({ ok: true, item: { id: "u-pab" } });
  });
});

const task = (id: string, extra: Record<string, unknown>) => ({
  id,
  title: id,
  assigneeId: "p",
  categoryId: null as string | null,
  dueAt: null as string | null,
  allDay: false,
  doneAt: null as string | null,
  points: 1,
  ...extra,
});

describe("filtering tasks", () => {
  const tasks = [
    task("yesterday", { dueAt: "2026-12-02T18:00:00Z" }),
    task("today", { dueAt: "2026-12-03T17:00:00Z", assigneeId: "l" }),
    task("tomorrow", { dueAt: "2026-12-04T08:00:00Z", categoryId: "casa" }),
    task("sunday", { dueAt: "2026-12-06T10:00:00Z" }),
    task("next-week", { dueAt: "2026-12-08T10:00:00Z" }),
    task("undated", {}),
    task("done", { dueAt: "2026-12-03T09:00:00Z", doneAt: "2026-12-03T09:30:00Z" }),
    task("nobodys", { dueAt: "2026-12-10T10:00:00Z", assigneeId: null }),
  ];
  const ids = (f: Partial<Parameters<typeof filterTasks>[1]>) =>
    filterTasks(tasks, { status: "pending", assigneeId: null, when: "any", categoryId: null, ...f }, NOW).map((t) => t.id);

  it("pending, soonest first, undated last", () => {
    expect(ids({})).toEqual(["yesterday", "today", "tomorrow", "sunday", "next-week", "nobodys", "undated"]);
  });

  it("by status, person, category and day", () => {
    expect(ids({ status: "done" })).toEqual(["done"]);
    expect(ids({ status: "overdue" })).toEqual(["yesterday"]);
    expect(ids({ assigneeId: "l" })).toEqual(["today"]);
    expect(ids({ assigneeId: NOBODY })).toEqual(["nobodys"]);
    expect(ids({ categoryId: "casa" })).toEqual(["tomorrow"]);
    expect(ids({ when: "today" })).toEqual(["today"]);
    expect(ids({ when: "tomorrow" })).toEqual(["tomorrow"]);
    expect(ids({ when: "this_week" })).toEqual(["yesterday", "today", "tomorrow", "sunday"]);
    expect(ids({ when: "no_date" })).toEqual(["undated"]);
    expect(ids({ status: "all", when: "today" })).toEqual(["done", "today"]);
  });
});

describe("a task for Claude", () => {
  it("readable, with its ids", () => {
    const view = taskView(
      { ...task("t1", { dueAt: "2026-12-04T18:00:00Z", categoryId: "casa", points: 3 }), title: "Bajar la basura", stepsDone: 1, stepsTotal: 3 },
      { name: (id) => (id === "p" ? "Patricia" : "?"), categories: [{ id: "casa", name: "Casa", color: "teal" }], me: "p", now: NOW },
    );
    expect(view).toEqual({
      id: "t1",
      title: "Bajar la basura",
      assignee: "Patricia (me)",
      category: "Casa",
      due: "Mañana 19:00",
      due_at: "2026-12-04T18:00:00Z",
      all_day: false,
      done: false,
      overdue: false,
      points: 3,
      steps: "1/3",
    });
  });
});
