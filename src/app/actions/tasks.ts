"use server";

import { z } from "zod";
import { refreshAllScreens } from "@/lib/revalidate";
import { createClient } from "@/lib/supabase/server";

export type ActionResult = { error?: string };

const SAVE_ERROR = "No se ha podido guardar. Vuelve a probar.";

/** Marks a task as done (now) or back to pending. RLS limits it to my groups. */
export async function setTaskDone(taskId: string, done: boolean): Promise<ActionResult> {
  const input = z.object({ taskId: z.uuid(), done: z.boolean() }).safeParse({ taskId, done });
  if (!input.success) return { error: SAVE_ERROR };

  const supabase = await createClient();
  const { error, count } = await supabase
    .from("tasks")
    .update({ done_at: input.data.done ? new Date().toISOString() : null }, { count: "exact" })
    .eq("id", input.data.taskId);
  if (error || count === 0) return { error: SAVE_ERROR };

  refreshAllScreens();
  return {};
}

/** Moves a task to another category of its group (null: «Sin categoría»). */
export async function moveTask(taskId: string, categoryId: string | null): Promise<ActionResult> {
  const input = z
    .object({ taskId: z.uuid(), categoryId: z.uuid().nullable() })
    .safeParse({ taskId, categoryId });
  if (!input.success) return { error: SAVE_ERROR };

  const supabase = await createClient();
  // The composite FK rejects a category from another group.
  const { error, count } = await supabase
    .from("tasks")
    .update({ category_id: input.data.categoryId }, { count: "exact" })
    .eq("id", input.data.taskId);
  if (error || count === 0) return { error: SAVE_ERROR };

  refreshAllScreens();
  return {};
}
