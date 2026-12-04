"use server";

import { z } from "zod";
import { moveToDay } from "@/lib/dates";
import { nextDueAt, REPEAT_RULES, type RepeatRule } from "@/lib/recurrence";
import { isDay } from "@/lib/timeline";
import { refreshAllScreens } from "@/lib/revalidate";
import { createClient } from "@/lib/supabase/server";

export type ActionResult = { error?: string };

const SAVE_ERROR = "No se ha podido guardar. Vuelve a probar.";
const id = z.uuid();

type Supabase = Awaited<ReturnType<typeof createClient>>;

/**
 * Creates the next occurrence of a repeating task that was just completed,
 * unless it already exists (completing, undoing and completing again must not
 * duplicate it). Steps are copied unchecked.
 */
async function createNextOccurrence(supabase: Supabase, taskId: string) {
  const { data: task } = await supabase
    .from("tasks")
    .select("group_id, title, assignee_id, category_id, due_at, all_day, repeat_rule, remind_minutes, task_steps(text, position)")
    .eq("id", taskId)
    .single();
  if (!task?.repeat_rule) return;

  // Already created (done → undo → done again): nothing to do.
  const existing = await supabase.from("tasks").select("id").eq("repeat_of", taskId).limit(1);
  if (existing.data?.length) return;

  const dueAt = nextDueAt(task.due_at, task.repeat_rule as RepeatRule, new Date());
  const { data: next, error } = await supabase
    .from("tasks")
    .insert({
      // Marks it as a continuation: the assignee isn't notified of a «new» task.
      repeat_of: taskId,
      group_id: task.group_id,
      title: task.title,
      assignee_id: task.assignee_id,
      category_id: task.category_id,
      due_at: dueAt,
      all_day: task.all_day,
      repeat_rule: task.repeat_rule,
      remind_minutes: task.remind_minutes,
    })
    .select("id")
    .single();
  if (error || !next || task.task_steps.length === 0) return;
  await supabase
    .from("task_steps")
    .insert(task.task_steps.map((s) => ({ task_id: next.id, text: s.text, position: s.position })));
}

/** Marks a task as done (now) or back to pending. A repeating task spawns its next occurrence. */
export async function setTaskDone(taskId: string, done: boolean): Promise<ActionResult> {
  const input = z.object({ taskId: id, done: z.boolean() }).safeParse({ taskId, done });
  if (!input.success) return { error: SAVE_ERROR };

  const supabase = await createClient();
  const { error, count } = await supabase
    .from("tasks")
    .update({ done_at: input.data.done ? new Date().toISOString() : null }, { count: "exact" })
    .eq("id", input.data.taskId);
  if (error || count === 0) return { error: SAVE_ERROR };
  if (input.data.done) await createNextOccurrence(supabase, input.data.taskId);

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
  })
  .partial();

export type TaskPatch = z.input<typeof patchSchema>;

/** Edits fields of a task. FKs reject an assignee or category from another group. */
export async function updateTask(taskId: string, patch: TaskPatch): Promise<ActionResult> {
  const input = z.object({ taskId: id, patch: patchSchema }).safeParse({ taskId, patch });
  if (!input.success) return { error: SAVE_ERROR };
  const p = input.data.patch;

  const supabase = await createClient();
  const { error, count } = await supabase
    .from("tasks")
    .update(
      {
        title: p.title,
        assignee_id: p.assigneeId,
        category_id: p.categoryId,
        due_at: p.dueAt,
        all_day: p.allDay,
        repeat_rule: p.repeatRule,
        remind_minutes: p.remindMinutes,
      },
      { count: "exact" },
    )
    .eq("id", input.data.taskId);
  if (error || count === 0) return { error: SAVE_ERROR };

  refreshAllScreens();
  return {};
}

export async function deleteTask(taskId: string): Promise<ActionResult> {
  if (!id.safeParse(taskId).success) return { error: SAVE_ERROR };
  const supabase = await createClient();
  const { error, count } = await supabase.from("tasks").delete({ count: "exact" }).eq("id", taskId);
  if (error || count === 0) return { error: "No se ha podido borrar. Vuelve a probar." };
  refreshAllScreens();
  return {};
}

export async function addStep(taskId: string, text: string): Promise<ActionResult> {
  const input = z.object({ taskId: id, text: z.string().trim().min(1).max(200) }).safeParse({ taskId, text });
  if (!input.success) return { error: SAVE_ERROR };
  const supabase = await createClient();
  const { count } = await supabase
    .from("task_steps")
    .select("id", { count: "exact", head: true })
    .eq("task_id", input.data.taskId);
  const { error } = await supabase
    .from("task_steps")
    .insert({ task_id: input.data.taskId, text: input.data.text, position: count ?? 0 });
  if (error) return { error: SAVE_ERROR };
  refreshAllScreens();
  return {};
}

export async function setStepDone(stepId: string, done: boolean): Promise<ActionResult> {
  const input = z.object({ stepId: id, done: z.boolean() }).safeParse({ stepId, done });
  if (!input.success) return { error: SAVE_ERROR };
  const supabase = await createClient();
  const { error, count } = await supabase
    .from("task_steps")
    .update({ done: input.data.done }, { count: "exact" })
    .eq("id", input.data.stepId);
  if (error || count === 0) return { error: SAVE_ERROR };
  refreshAllScreens();
  return {};
}

export async function deleteStep(stepId: string): Promise<ActionResult> {
  if (!id.safeParse(stepId).success) return { error: SAVE_ERROR };
  const supabase = await createClient();
  const { error, count } = await supabase.from("task_steps").delete({ count: "exact" }).eq("id", stepId);
  if (error || count === 0) return { error: SAVE_ERROR };
  refreshAllScreens();
  return {};
}

export async function addComment(taskId: string, body: string): Promise<ActionResult> {
  const input = z.object({ taskId: id, body: z.string().trim().min(1).max(2000) }).safeParse({ taskId, body });
  if (!input.success) return { error: "Escribe algo antes de enviar." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("task_comments")
    .insert({ task_id: input.data.taskId, body: input.data.body });
  if (error) return { error: "No se ha podido enviar el comentario." };
  refreshAllScreens();
  return {};
}

/** Moves a task to another day, keeping its local time (Timeline › Semana drag & drop). */
export async function rescheduleTask(taskId: string, day: string): Promise<ActionResult> {
  const input = z.object({ taskId: id, day: z.string().refine(isDay) }).safeParse({ taskId, day });
  if (!input.success) return { error: SAVE_ERROR };

  const supabase = await createClient();
  const { data: task } = await supabase.from("tasks").select("due_at, all_day").eq("id", input.data.taskId).single();
  if (!task) return { error: SAVE_ERROR };
  const dueAt = task.due_at
    ? moveToDay(task.due_at, task.all_day, input.data.day)
    : moveToDay(new Date().toISOString(), true, input.data.day);

  const { error } = await supabase
    .from("tasks")
    .update({ due_at: dueAt, all_day: task.due_at ? task.all_day : true })
    .eq("id", input.data.taskId);
  if (error) return { error: SAVE_ERROR };

  refreshAllScreens();
  return {};
}

/** Insight «Activar aviso»: a reminder `minutes` before for the pending tasks of a category that have none (or a shorter one). */
export async function remindCategory(categoryId: string, minutes: number): Promise<ActionResult & { count?: number }> {
  const input = z
    .object({ categoryId: id, minutes: z.number().int().min(0).max(60 * 24 * 7) })
    .safeParse({ categoryId, minutes });
  if (!input.success) return { error: SAVE_ERROR };
  const supabase = await createClient();
  const { error, count } = await supabase
    .from("tasks")
    .update({ remind_minutes: input.data.minutes }, { count: "exact" })
    .eq("category_id", input.data.categoryId)
    .is("done_at", null)
    .or(`remind_minutes.is.null,remind_minutes.lt.${input.data.minutes}`);
  if (error) return { error: SAVE_ERROR };
  refreshAllScreens();
  return { count: count ?? 0 };
}
