"use server";

import { z } from "zod";
import { getUser } from "@/lib/auth";
import { moveToDay } from "@/lib/dates";
import { addCommentAs, setTaskDoneAs, updateTaskAs } from "@/lib/core/tasks";
import { fromPbDate } from "@/lib/pb/convert";
import { pbId } from "@/lib/pb/ids";
import { createClient } from "@/lib/pb/server";
import type { TaskRecord } from "@/lib/pb/types";
import { REPEAT_RULES } from "@/lib/recurrence";
import { refreshAllScreens } from "@/lib/revalidate";
import { isDay } from "@/lib/timeline";

export type ActionResult = { error?: string };

const SAVE_ERROR = "No se ha podido guardar. Vuelve a probar.";
const id = pbId;

/** Marks a task as done (now) or back to pending. A repeating task spawns its next occurrence. */
export async function setTaskDone(taskId: string, done: boolean): Promise<ActionResult> {
  const input = z.object({ taskId: id, done: z.boolean() }).safeParse({ taskId, done });
  if (!input.success) return { error: SAVE_ERROR };

  const [user, pb] = await Promise.all([getUser(), createClient()]);
  try {
    await setTaskDoneAs({ pb, userId: user.id }, input.data.taskId, input.data.done);
  } catch {
    return { error: SAVE_ERROR };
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
    assigneeId: id.nullable(),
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

  // Outside the try: its redirect to /bienvenida must not become «no se ha podido guardar».
  const [pb, user] = await Promise.all([createClient(), getUser()]);
  try {
    await updateTaskAs({ pb, userId: user.id }, input.data.taskId, p);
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
    await addCommentAs({ pb, userId: user.id }, input.data.taskId, input.data.body);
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
