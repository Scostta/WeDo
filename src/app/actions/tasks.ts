"use server";

import type PocketBase from "pocketbase";
import { z } from "zod";
import { getUser } from "@/lib/auth";
import { moveToDay } from "@/lib/dates";
import { commentDrafts, taskChangeDrafts } from "@/lib/notify";
import { commenters, groupContext, saveDrafts, snapshot } from "@/lib/notify-server";
import { fromPbDate, toPbDate, toPbMinutes } from "@/lib/pb/convert";
import { pbId } from "@/lib/pb/ids";
import { createClient } from "@/lib/pb/server";
import type { StepRecord, TaskRecord } from "@/lib/pb/types";
import { monthlyDay, nextDueAt, REPEAT_RULES } from "@/lib/recurrence";
import { refreshAllScreens } from "@/lib/revalidate";
import { isDay } from "@/lib/timeline";

export type ActionResult = { error?: string };

const SAVE_ERROR = "No se ha podido guardar. Vuelve a probar.";
const id = pbId;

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

/** Marks a task as done (now) or back to pending. A repeating task spawns its next occurrence. */
export async function setTaskDone(taskId: string, done: boolean): Promise<ActionResult> {
  const input = z.object({ taskId: id, done: z.boolean() }).safeParse({ taskId, done });
  if (!input.success) return { error: SAVE_ERROR };

  const [user, pb] = await Promise.all([getUser(), createClient()]);
  let before: TaskRecord;
  let after: TaskRecord;
  try {
    before = await pb.collection("tasks").getOne<TaskRecord>(input.data.taskId);
    after = await pb
      .collection("tasks")
      .update<TaskRecord>(before.id, { done_at: input.data.done ? new Date().toISOString() : "" });
    // Always (it does nothing if it's there): a retry after a failure half-way
    // must still create the next one.
    if (input.data.done) await createNextOccurrence(pb, after, user.id);
  } catch {
    return { error: SAVE_ERROR };
  }

  if (input.data.done && !before.done_at) {
    // The task is saved: a failed notice must not undo the tick on screen.
    try {
      const [{ members, actorName }, people] = await Promise.all([
        groupContext(pb, after.group, user.id),
        commenters(pb, after.id),
      ]);
      await saveDrafts(
        taskChangeDrafts({
          before: snapshot(before),
          after: snapshot(after),
          actor: { id: user.id, name: actorName },
          members,
          commenters: people,
        }),
      );
    } catch (error) {
      console.error("done notification failed", error);
    }
  }

  refreshAllScreens();
  return {};
}

/** Moves a task to another category of its group (null: «Sin categoría»). */
export async function moveTask(taskId: string, categoryId: string | null): Promise<ActionResult> {
  return updateTask(taskId, { categoryId });
}

const patchSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    assigneeId: id,
    categoryId: id.nullable(),
    dueAt: z.iso.datetime({ offset: true }).nullable(),
    allDay: z.boolean(),
    repeatRule: z.enum(REPEAT_RULES).nullable(),
    remindMinutes: z.number().int().min(0).max(60 * 24 * 7).nullable(),
    points: z.union([z.literal(1), z.literal(3), z.literal(5)]),
  })
  .partial();

export type TaskPatch = z.input<typeof patchSchema>;

/** Edits fields of a task. PocketBase rejects an assignee or category from another group. */
export async function updateTask(taskId: string, patch: TaskPatch): Promise<ActionResult> {
  const input = z.object({ taskId: id, patch: patchSchema }).safeParse({ taskId, patch });
  if (!input.success) return { error: SAVE_ERROR };
  const p = input.data.patch;

  const body: Record<string, unknown> = {};
  if (p.title !== undefined) body.title = p.title;
  if (p.assigneeId !== undefined) body.assignee = p.assigneeId;
  if (p.categoryId !== undefined) body.category = p.categoryId ?? "";
  if (p.dueAt !== undefined) body.due_at = toPbDate(p.dueAt);
  if (p.allDay !== undefined) body.all_day = p.allDay;
  if (p.repeatRule !== undefined) body.repeat_rule = p.repeatRule ?? "";
  if (p.remindMinutes !== undefined) body.remind_minutes = toPbMinutes(p.remindMinutes);
  if (p.points !== undefined) body.points = p.points;

  // Outside the try: its redirect to /bienvenida must not become «no se ha podido guardar».
  const [pb, user] = await Promise.all([createClient(), p.assigneeId !== undefined ? getUser() : null]);
  try {
    // Only a new assignee is notified, so the old state matters only then.
    const before = user ? await pb.collection("tasks").getOne<TaskRecord>(input.data.taskId) : null;
    const after = await pb.collection("tasks").update<TaskRecord>(input.data.taskId, body);
    if (user && before && before.assignee !== after.assignee) {
      const { members, actorName } = await groupContext(pb, after.group, user.id);
      await saveDrafts(
        taskChangeDrafts({
          before: snapshot(before),
          after: snapshot(after),
          actor: { id: user.id, name: actorName },
          members,
        }),
      );
    }
  } catch {
    return { error: SAVE_ERROR };
  }

  refreshAllScreens();
  return {};
}

export async function deleteTask(taskId: string): Promise<ActionResult> {
  if (!id.safeParse(taskId).success) return { error: SAVE_ERROR };
  const pb = await createClient();
  try {
    await pb.collection("tasks").delete(taskId);
  } catch {
    return { error: "No se ha podido borrar. Vuelve a probar." };
  }
  refreshAllScreens();
  return {};
}

export async function addStep(taskId: string, text: string): Promise<ActionResult> {
  const input = z.object({ taskId: id, text: z.string().trim().min(1).max(200) }).safeParse({ taskId, text });
  if (!input.success) return { error: SAVE_ERROR };
  const pb = await createClient();
  try {
    const { totalItems } = await pb
      .collection("task_steps")
      .getList(1, 1, { filter: pb.filter("task = {:taskId}", { taskId: input.data.taskId }), fields: "id" });
    await pb
      .collection("task_steps")
      .create({ task: input.data.taskId, text: input.data.text, position: totalItems });
  } catch {
    return { error: SAVE_ERROR };
  }
  refreshAllScreens();
  return {};
}

export async function setStepDone(stepId: string, done: boolean): Promise<ActionResult> {
  const input = z.object({ stepId: id, done: z.boolean() }).safeParse({ stepId, done });
  if (!input.success) return { error: SAVE_ERROR };
  const pb = await createClient();
  try {
    await pb.collection("task_steps").update(input.data.stepId, { done: input.data.done });
  } catch {
    return { error: SAVE_ERROR };
  }
  refreshAllScreens();
  return {};
}

export async function deleteStep(stepId: string): Promise<ActionResult> {
  if (!id.safeParse(stepId).success) return { error: SAVE_ERROR };
  const pb = await createClient();
  try {
    await pb.collection("task_steps").delete(stepId);
  } catch {
    return { error: SAVE_ERROR };
  }
  refreshAllScreens();
  return {};
}

export async function addComment(taskId: string, body: string): Promise<ActionResult> {
  const input = z.object({ taskId: id, body: z.string().trim().min(1).max(2000) }).safeParse({ taskId, body });
  if (!input.success) return { error: "Escribe algo antes de enviar." };
  const [user, pb] = await Promise.all([getUser(), createClient()]);
  try {
    await pb.collection("task_comments").create({ task: input.data.taskId, user: user.id, body: input.data.body });
    const task = await pb.collection("tasks").getOne<TaskRecord>(input.data.taskId);
    const { members, actorName } = await groupContext(pb, task.group, user.id);
    await saveDrafts(
      commentDrafts({ task: snapshot(task), actor: { id: user.id, name: actorName }, body: input.data.body, members }),
    );
  } catch {
    return { error: "No se ha podido enviar el comentario." };
  }
  refreshAllScreens();
  return {};
}

/** Moves a task to another day, keeping its local time (Timeline › Semana drag & drop). */
export async function rescheduleTask(taskId: string, day: string): Promise<ActionResult> {
  const input = z.object({ taskId: id, day: z.string().refine(isDay) }).safeParse({ taskId, day });
  if (!input.success) return { error: SAVE_ERROR };

  const pb = await createClient();
  try {
    const task = await pb.collection("tasks").getOne<TaskRecord>(input.data.taskId, { fields: "id,due_at,all_day" });
    const dueAt = fromPbDate(task.due_at);
    await pb.collection("tasks").update(task.id, {
      due_at: dueAt
        ? moveToDay(dueAt, task.all_day, input.data.day)
        : moveToDay(new Date().toISOString(), true, input.data.day),
      all_day: dueAt ? task.all_day : true,
    });
  } catch {
    return { error: SAVE_ERROR };
  }

  refreshAllScreens();
  return {};
}

/** Insight «Activar aviso»: a reminder `minutes` before for the pending tasks of a category that have none (or a shorter one). */
export async function remindCategory(categoryId: string, minutes: number): Promise<ActionResult & { count?: number }> {
  const input = z
    .object({ categoryId: id, minutes: z.number().int().min(0).max(60 * 24 * 7) })
    .safeParse({ categoryId, minutes });
  if (!input.success) return { error: SAVE_ERROR };
  const pb = await createClient();
  try {
    // «No reminder» is -1, so «less than» covers it too.
    const tasks = await pb.collection("tasks").getFullList<Pick<TaskRecord, "id">>({
      filter: pb.filter('category = {:categoryId} && done_at = "" && remind_minutes < {:minutes}', input.data),
      fields: "id",
    });
    if (tasks.length > 0) {
      const batch = pb.createBatch();
      for (const t of tasks) batch.collection("tasks").update(t.id, { remind_minutes: input.data.minutes });
      await batch.send();
    }
    refreshAllScreens();
    return { count: tasks.length };
  } catch {
    return { error: SAVE_ERROR };
  }
}
