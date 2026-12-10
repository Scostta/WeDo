import { describe, expect, it } from "vitest";
import { planTick, type TickTask } from "./plan";

// «Now»: Friday 4 Dec 2026, 10:00 Madrid (09:00 UTC).
const NOW = new Date("2026-12-04T09:00:00Z");
const members = new Set(["g:ana", "g:bea", "g:carlos"]);
const isMember = (group: string, user: string) => members.has(`${group}:${user}`);

const task = (id: string, patch: Partial<TickTask>): TickTask => ({
  id,
  group: "g",
  title: id,
  assignee: "bea",
  createdBy: "bea",
  dueAt: null,
  allDay: false,
  remindMinutes: null,
  doneAt: null,
  ...patch,
});

const TASKS = [
  // Due 10:20, reminder 30 min before: due now. Created by Ana, for Bea.
  task("pronto", { createdBy: "ana", dueAt: "2026-12-04T09:20:00Z", remindMinutes: 30 }),
  // Due 11:00, reminder 30: not yet.
  task("luego", { dueAt: "2026-12-04T10:00:00Z", remindMinutes: 30 }),
  // Done, no reminder, all-day: none of these.
  task("hecha", { dueAt: "2026-12-04T09:20:00Z", remindMinutes: 30, doneAt: "2026-12-04T08:00:00Z" }),
  task("sin-aviso", { dueAt: "2026-12-04T09:20:00Z" }),
  task("todo-el-dia", { dueAt: "2026-12-03T23:00:00Z", allDay: true, remindMinutes: 30 }),
  // Overdue yesterday, for Carlos.
  task("ayer", { assignee: "carlos", createdBy: "carlos", dueAt: "2026-12-03T18:00:00Z" }),
];

const plan = (now: Date, existing = new Set<string>(), digestOff = new Set(["carlos"])) =>
  planTick({ now, tasks: TASKS, isMember, digestOff, existing });

describe("the every-minute clock", () => {
  it("reminds the assignee and the creator, only for timed pending tasks due within their reminder", () => {
    const reminders = plan(NOW).filter((n) => n.type === "reminder");
    expect(reminders.map((n) => `${n.task}:${n.user}`).sort()).toEqual(["pronto:ana", "pronto:bea"]);
  });

  it("creates no duplicates when it runs again", () => {
    const first = plan(NOW);
    const again = plan(new Date("2026-12-04T09:01:00Z"), new Set(first.map((n) => n.dedupeKey)));
    expect(again).toEqual([]);
  });

  it("doesn't remind people who aren't in the group any more", () => {
    const outsider = task("x", { assignee: "dani", createdBy: "dani", dueAt: "2026-12-04T09:20:00Z", remindMinutes: 30 });
    const planned = planTick({ now: NOW, tasks: [outsider], isMember, digestOff: new Set(), existing: new Set() });
    expect(planned.filter((n) => n.type === "reminder")).toEqual([]);
  });

  it("drops reminders more than an hour late", () => {
    const late = plan(new Date("2026-12-04T10:21:00Z")).filter((n) => n.type === "reminder" && n.task === "pronto");
    expect(late).toEqual([]);
  });

  it("sends the digest between 9 and 12 to people with it on and something today", () => {
    const digests = plan(NOW).filter((n) => n.type === "daily_digest");
    expect(digests.map((n) => n.user)).toEqual(["bea"]);
    // Today: pronto, luego, sin-aviso and the all-day one (done tasks don't count).
    expect(digests[0]?.payload.today).toBe(4);
  });

  it("one digest per day, none before 9:00", () => {
    const first = plan(NOW);
    expect(plan(new Date("2026-12-04T09:30:00Z"), new Set(first.map((n) => n.dedupeKey))).filter((n) => n.type === "daily_digest")).toEqual([]);
    expect(plan(new Date("2026-12-05T07:59:00Z")).filter((n) => n.type === "daily_digest")).toEqual([]);
  });

  it("an unassigned task reminds its creator and counts in nobody's digest", () => {
    const nobodys = task("de-nadie", { assignee: null, createdBy: "ana", dueAt: "2026-12-04T09:20:00Z", remindMinutes: 30 });
    const planned = planTick({ now: NOW, tasks: [nobodys], isMember, digestOff: new Set(), existing: new Set() });
    expect(planned.map((n) => `${n.type}:${n.user}`)).toEqual(["reminder:ana"]);
  });

  it("counts overdue tasks in the digest", () => {
    const digests = plan(NOW, new Set(), new Set()).filter((n) => n.type === "daily_digest");
    expect(digests.find((n) => n.user === "carlos")?.payload).toMatchObject({ today: 0, overdue: 1 });
  });
});
