import { describe, expect, it } from "vitest";
import { commentDrafts, taskChangeDrafts, type TaskSnapshot } from "./notify";

const ana = { id: "ana", name: "Ana" };
const bea = { id: "bea", name: "Bea" };
const carlos = { id: "carlos", name: "Carlos" };
const members = new Set(["ana", "bea", "carlos"]);

const task = (patch: Partial<TaskSnapshot> = {}): TaskSnapshot => ({
  id: "t1",
  group: "g1",
  title: "Para Bea",
  assignee: "bea",
  createdBy: "ana",
  dueAt: null,
  allDay: false,
  doneAt: null,
  repeatOf: null,
  ...patch,
});

const who = (drafts: { user: string; type: string }[], type: string) =>
  drafts.filter((d) => d.type === type).map((d) => d.user).sort();

describe("notifications when a task changes", () => {
  it("tells the assignee about a task someone gave them, naming who", () => {
    const drafts = taskChangeDrafts({ before: null, after: task(), actor: ana, members });
    expect(who(drafts, "assigned")).toEqual(["bea"]);
    expect(drafts[0]?.payload.actor_name).toBe("Ana");
  });

  it("doesn't tell anyone about tasks they assign to themselves", () => {
    expect(taskChangeDrafts({ before: null, after: task({ assignee: "ana" }), actor: ana, members })).toEqual([]);
  });

  it("tells the new person when reassigned, and nobody for other edits", () => {
    const reassigned = taskChangeDrafts({ before: task(), after: task({ assignee: "carlos" }), actor: ana, members });
    expect(who(reassigned, "assigned")).toEqual(["carlos"]);
    expect(taskChangeDrafts({ before: task(), after: task({ title: "Otra" }), actor: ana, members })).toEqual([]);
  });

  it("an unassigned task tells nobody; completing it tells its creator, not who took it", () => {
    expect(taskChangeDrafts({ before: null, after: task({ assignee: null }), actor: ana, members })).toEqual([]);
    // pb_hooks gives it to whoever completes it (Carlos).
    const drafts = taskChangeDrafts({
      before: task({ assignee: null }),
      after: task({ assignee: "carlos", doneAt: "2026-12-04T10:00:00.000Z" }),
      actor: carlos,
      members,
    });
    expect(who(drafts, "assigned")).toEqual([]);
    expect(who(drafts, "done")).toEqual(["ana"]);
  });

  it("unassigning a task tells nobody", () => {
    expect(taskChangeDrafts({ before: task(), after: task({ assignee: null }), actor: ana, members })).toEqual([]);
  });

  it("the next occurrence of a repeating task is not a new assignment", () => {
    expect(taskChangeDrafts({ before: null, after: task({ repeatOf: "t0" }), actor: ana, members })).toEqual([]);
  });

  it("on completion tells the creator, the assignee and who commented, not who completed it", () => {
    const drafts = taskChangeDrafts({
      before: task({ assignee: "carlos" }),
      after: task({ assignee: "carlos", doneAt: "2026-12-04T10:00:00.000Z" }),
      actor: carlos,
      members,
      commenters: ["bea", "carlos"],
    });
    expect(who(drafts, "done")).toEqual(["ana", "bea"]);
  });

  it("only current members are told", () => {
    const drafts = taskChangeDrafts({
      before: task(),
      after: task({ doneAt: "2026-12-04T10:00:00.000Z" }),
      actor: bea,
      members: new Set(["bea"]),
    });
    expect(drafts).toEqual([]);
  });

  it("undoing or completing again an already done task tells nobody", () => {
    const done = task({ doneAt: "2026-12-04T10:00:00.000Z" });
    expect(taskChangeDrafts({ before: done, after: task(), actor: bea, members })).toEqual([]);
  });
});

describe("notifications for a comment", () => {
  it("tells the creator and the assignee, not the author", () => {
    const drafts = commentDrafts({ task: task({ assignee: "carlos" }), actor: bea, body: "Ya voy yo", members });
    expect(who(drafts, "comment")).toEqual(["ana", "carlos"]);
    expect(drafts[0]?.payload.comment).toBe("Ya voy yo");
  });

  it("a comment on an unassigned task tells its creator", () => {
    const drafts = commentDrafts({ task: task({ assignee: null }), actor: bea, body: "Lo hago yo", members });
    expect(who(drafts, "comment")).toEqual(["ana"]);
  });

  it("shortens long comments to 140 characters", () => {
    const drafts = commentDrafts({ task: task(), actor: carlos, body: "x".repeat(300), members });
    expect(drafts[0]?.payload.comment).toHaveLength(140);
  });
});
