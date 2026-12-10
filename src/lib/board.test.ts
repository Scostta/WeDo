import { describe, expect, it } from "vitest";
import { activeFilterCount, buildSections, DEFAULT_FILTERS, UNASSIGNED, type BoardCategory, type BoardTask } from "@/lib/board";

const now = new Date("2026-12-03T11:00:00Z");
const ME = "me-id";
const OTHER = "other-id";

const categories: BoardCategory[] = [
  { id: "casa", name: "Casa", color: "teal" },
  { id: "compra", name: "Compra", color: "amber" },
];

let n = 0;
function task(extra: Partial<BoardTask>): BoardTask {
  n += 1;
  return {
    id: `t${n}`,
    title: `Tarea ${n}`,
    assigneeId: ME,
    categoryId: "casa",
    dueAt: null,
    allDay: false,
    doneAt: null,
    stepsDone: 0,
    stepsTotal: 0,
    points: 1,
    ...extra,
  };
}

const keys = (sections: ReturnType<typeof buildSections>) => sections.map((s) => s.key);
const ids = (list: BoardTask[]) => list.map((t) => t.id);

describe("buildSections", () => {
  it("puts overdue tasks first, out of their category", () => {
    const late = task({ dueAt: "2026-12-02T19:00:00Z" });
    const onTime = task({ dueAt: "2026-12-04T08:00:00Z" });
    const sections = buildSections([late, onTime], categories, DEFAULT_FILTERS, ME, now);
    expect(keys(sections)).toEqual(["overdue", "casa", "compra", "none"]);
    expect(ids(sections[0]!.pending)).toEqual([late.id]);
    expect(ids(sections[1]!.pending)).toEqual([onTime.id]);
  });

  it("has no overdue block when nothing is late", () => {
    const sections = buildSections([task({})], categories, DEFAULT_FILTERS, ME, now);
    expect(keys(sections)).toEqual(["casa", "compra", "none"]);
  });

  it("splits done tasks from pending ones, most recent first", () => {
    const pending = task({});
    const doneOld = task({ doneAt: "2026-12-01T10:00:00Z" });
    const doneNew = task({ doneAt: "2026-12-03T10:00:00Z" });
    const [casa] = buildSections([pending, doneOld, doneNew], categories, DEFAULT_FILTERS, ME, now);
    expect(ids(casa!.pending)).toEqual([pending.id]);
    expect(ids(casa!.done)).toEqual([doneNew.id, doneOld.id]);
  });

  it("sorts pending by due date, undated last", () => {
    const undated = task({ title: "A" });
    const later = task({ dueAt: "2026-12-05T10:00:00Z" });
    const sooner = task({ dueAt: "2026-12-04T10:00:00Z" });
    const [casa] = buildSections([undated, later, sooner], categories, DEFAULT_FILTERS, ME, now);
    expect(ids(casa!.pending)).toEqual([sooner.id, later.id, undated.id]);
  });

  it("collects tasks without category (or with an unknown one) in «Sin categoría»", () => {
    const none = task({ categoryId: null });
    const orphan = task({ categoryId: "deleted" });
    const sections = buildSections([none, orphan], categories, DEFAULT_FILTERS, ME, now);
    expect(ids(sections.at(-1)!.pending).sort()).toEqual([none.id, orphan.id].sort());
  });

  it("keeps empty categories (they become drop targets while dragging)", () => {
    const sections = buildSections([], categories, DEFAULT_FILTERS, ME, now);
    expect(keys(sections)).toEqual(["casa", "compra", "none"]);
  });

  it("filters by me", () => {
    const mine = task({});
    const theirs = task({ assigneeId: OTHER });
    const [casa] = buildSections([mine, theirs], categories, { ...DEFAULT_FILTERS, person: "me" }, ME, now);
    expect(ids(casa!.pending)).toEqual([mine.id]);
  });

  it("filters by another person", () => {
    const mine = task({});
    const theirs = task({ assigneeId: OTHER });
    const [casa] = buildSections([mine, theirs], categories, { ...DEFAULT_FILTERS, person: OTHER }, ME, now);
    expect(ids(casa!.pending)).toEqual([theirs.id]);
  });

  it("filters unassigned tasks; «Mías» doesn't include them, «Todos» does", () => {
    const mine = task({});
    const nobodys = task({ assigneeId: null });
    const only = (person: string) =>
      ids(buildSections([mine, nobodys], categories, { ...DEFAULT_FILTERS, person }, ME, now)[0]!.pending);
    expect(only(UNASSIGNED)).toEqual([nobodys.id]);
    expect(only("me")).toEqual([mine.id]);
    expect(only("all").sort()).toEqual([mine.id, nobodys.id].sort());
  });

  it("filters by category and hides the other sections and «Sin categoría»", () => {
    const sections = buildSections(
      [task({}), task({ categoryId: "compra" })],
      categories,
      { ...DEFAULT_FILTERS, category: "compra" },
      ME,
      now,
    );
    expect(keys(sections)).toEqual(["compra"]);
  });

  it("filters by status", () => {
    const pending = task({});
    const done = task({ doneAt: "2026-12-03T10:00:00Z" });
    const [onlyPending] = buildSections([pending, done], categories, { ...DEFAULT_FILTERS, status: "pending" }, ME, now);
    expect(ids(onlyPending!.pending)).toEqual([pending.id]);
    expect(onlyPending!.done).toEqual([]);
    const [onlyDone] = buildSections([pending, done], categories, { ...DEFAULT_FILTERS, status: "done" }, ME, now);
    expect(onlyDone!.pending).toEqual([]);
    expect(ids(onlyDone!.done)).toEqual([done.id]);
  });

  it("does not show done tasks as overdue", () => {
    const doneLate = task({ dueAt: "2026-12-01T10:00:00Z", doneAt: "2026-12-02T10:00:00Z" });
    const sections = buildSections([doneLate], categories, DEFAULT_FILTERS, ME, now);
    expect(keys(sections)).not.toContain("overdue");
    expect(ids(sections[0]!.done)).toEqual([doneLate.id]);
  });
});

describe("activeFilterCount", () => {
  it("doesn't count Mías/Todos, counts the rest", () => {
    expect(activeFilterCount(DEFAULT_FILTERS)).toBe(0);
    expect(activeFilterCount({ ...DEFAULT_FILTERS, person: "me" })).toBe(0);
    expect(activeFilterCount({ person: OTHER, category: "casa", status: "done" })).toBe(3);
  });
});
