import type PocketBase from "pocketbase";
import { commentDrafts, taskChangeDrafts } from "@/lib/notify";
import { commenters, groupContext, saveDrafts, snapshot } from "@/lib/notify-server";
import { fromPbDate, toPbDate, toPbMinutes } from "@/lib/pb/convert";
import type { StepRecord, TaskRecord } from "@/lib/pb/types";
import type { Points } from "@/lib/points";
import { monthlyDay, nextDueAt, type RepeatRule } from "@/lib/recurrence";

/**
 * What a person does to tasks, the same from the app (Server Actions, with
 * the session cookie) and from Claude (the MCP endpoint, with an OAuth
 * token): the next occurrence of a repeating task, notifications to the
 * rest, points (pb_hooks) — always alike. `pb` acts as `userId`, so the API
 * rules decide what's allowed. Errors are thrown; callers word them.
 */
export type Actor = { pb: PocketBase; userId: string };

export type TaskFields = {
  title: string;
  /** null: unassigned («Sin asignar»). */
  assigneeId: string | null;
  categoryId: string | null;
  dueAt: string | null;
  allDay: boolean;
  repeatRule: RepeatRule | null;
  remindMinutes: number | null;
  points: Points;
};

/** A notification must never undo what was done: it's logged and dropped. */
async function notifySafely(work: () => Promise<void>, what: string) {
  try {
    await work();
  } catch (error) {
    console.error(`${what} notification failed`, error);
  }
}

/** A new task in a group; its assignee (if any, and not me) is told. */
export async function createTaskAs({ pb, userId }: Actor, groupId: string, t: TaskFields): Promise<TaskRecord> {
  const created = await pb.collection("tasks").create<TaskRecord>({
    group: groupId,
    title: t.title,
    assignee: t.assigneeId ?? "",
    category: t.categoryId ?? "",
    due_at: toPbDate(t.dueAt),
    all_day: t.allDay,
    repeat_rule: t.repeatRule ?? "",
    remind_minutes: toPbMinutes(t.remindMinutes),
    points: t.points,
    created_by: userId,
  });
  if (created.assignee && created.assignee !== userId) {
    await notifySafely(async () => {
      const { members, actorName } = await groupContext(pb, groupId, userId);
      await saveDrafts(
        taskChangeDrafts({ before: null, after: snapshot(created), actor: { id: userId, name: actorName }, members }),
      );
    }, "created");
  }
  return created;
}

/**
 * Creates the next occurrence of a repeating task that was just completed,
 * unless it already exists (completing, undoing and completing again must not
 * duplicate it, and the unique index on repeat_of covers two people at once).
 * Steps are copied unchecked.
 */
async function createNextOccurrence(pb: PocketBase, task: TaskRecord, userId: string) {
  if (!task.repeat_rule) return;

  // Already created (done → undo → done again): nothing to do.
  const existing = await pb
    .collection("tasks")
    .getList(1, 1, { filter: pb.filter("repeat_of = {:id}", { id: task.id }), fields: "id" });
  if (existing.totalItems > 0) return;

  // Monthly on the 31st: 28 Feb goes back to the 31st (the one before says so).
  const dueAt = fromPbDate(task.due_at);
  let dayOfMonth: number | undefined;
  if (dueAt && task.repeat_rule === "monthly" && task.repeat_of) {
    const previous = await pb
      .collection("tasks")
      .getOne<TaskRecord>(task.repeat_of, { fields: "due_at" })
      .catch(() => null);
    dayOfMonth = monthlyDay(dueAt, fromPbDate(previous?.due_at));
  }

  let next: TaskRecord;
  try {
    next = await pb.collection("tasks").create<TaskRecord>({
      // Marks it as a continuation: the assignee isn't notified of a «new» task.
      repeat_of: task.id,
      group: task.group,
      title: task.title,
      assignee: task.assignee,
      category: task.category,
      due_at: toPbDate(nextDueAt(dueAt, task.repeat_rule, new Date(), { dayOfMonth })),
      all_day: task.all_day,
      repeat_rule: task.repeat_rule,
      remind_minutes: task.remind_minutes,
      // Each occurrence gives its own points, the same as the last one.
      points: task.points,
      created_by: userId,
    });
  } catch (error) {
    // Someone else created it a moment ago (unique repeat_of).
    if ((error as { status?: number }).status === 400) return;
    throw error;
  }

  const steps = await pb.collection("task_steps").getFullList<StepRecord>({
    filter: pb.filter("task = {:id}", { id: task.id }),
    sort: "position,id",
  });
  if (steps.length === 0) return;
  const batch = pb.createBatch();
  for (const s of steps) batch.collection("task_steps").create({ task: next.id, text: s.text, position: s.position });
  await batch.send();
}

/**
 * Marks a task done (now) or pending again. A repeating task spawns its next
 * occurrence; completing it tells whoever takes part. Points: pb_hooks
 * (an unassigned task becomes mine when I complete it).
 */
export async function setTaskDoneAs({ pb, userId }: Actor, taskId: string, done: boolean): Promise<TaskRecord> {
  const before = await pb.collection("tasks").getOne<TaskRecord>(taskId);
  const after = await pb.collection("tasks").update<TaskRecord>(before.id, { done_at: done ? new Date().toISOString() : "" });
  // Always (it does nothing if it's there): a retry after a failure half-way
  // must still create the next one.
  if (done) await createNextOccurrence(pb, after, userId);

  if (done && !before.done_at) {
    await notifySafely(async () => {
      const [{ members, actorName }, people] = await Promise.all([groupContext(pb, after.group, userId), commenters(pb, after.id)]);
      await saveDrafts(
        taskChangeDrafts({
          before: snapshot(before),
          after: snapshot(after),
          actor: { id: userId, name: actorName },
          members,
          commenters: people,
        }),
      );
    }, "done");
  }
  return after;
}

/** Edits fields of a task. A new assignee is told. PocketBase rejects an assignee or category from another group. */
export async function updateTaskAs({ pb, userId }: Actor, taskId: string, p: Partial<TaskFields>): Promise<TaskRecord> {
  const body: Record<string, unknown> = {};
  if (p.title !== undefined) body.title = p.title;
  if (p.assigneeId !== undefined) body.assignee = p.assigneeId ?? "";
  if (p.categoryId !== undefined) body.category = p.categoryId ?? "";
  if (p.dueAt !== undefined) body.due_at = toPbDate(p.dueAt);
  if (p.allDay !== undefined) body.all_day = p.allDay;
  if (p.repeatRule !== undefined) body.repeat_rule = p.repeatRule ?? "";
  if (p.remindMinutes !== undefined) body.remind_minutes = toPbMinutes(p.remindMinutes);
  if (p.points !== undefined) body.points = p.points;

  // Only a new assignee is notified, so the old state matters only then.
  const before = p.assigneeId !== undefined ? await pb.collection("tasks").getOne<TaskRecord>(taskId) : null;
  const after = await pb.collection("tasks").update<TaskRecord>(taskId, body);
  if (before && before.assignee !== after.assignee) {
    await notifySafely(async () => {
      const { members, actorName } = await groupContext(pb, after.group, userId);
      await saveDrafts(
        taskChangeDrafts({ before: snapshot(before), after: snapshot(after), actor: { id: userId, name: actorName }, members }),
      );
    }, "assigned");
  }
  return after;
}

/** A comment as me; the task's people are told. */
export async function addCommentAs({ pb, userId }: Actor, taskId: string, body: string): Promise<void> {
  await pb.collection("task_comments").create({ task: taskId, user: userId, body });
  await notifySafely(async () => {
    const task = await pb.collection("tasks").getOne<TaskRecord>(taskId);
    const { members, actorName } = await groupContext(pb, task.group, userId);
    await saveDrafts(commentDrafts({ task: snapshot(task), actor: { id: userId, name: actorName }, body, members }));
  }, "comment");
}
