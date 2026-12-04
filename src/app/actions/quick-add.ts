"use server";

import { z } from "zod";
import type { BoardCategory } from "@/lib/board";
import type { CategoryColor } from "@/lib/colors";
import { getUser } from "@/lib/auth";
import { getActiveGroup, getMembers, type Member } from "@/lib/groups";
import { REPEAT_RULES } from "@/lib/recurrence";
import { refreshAllScreens } from "@/lib/revalidate";
import { createClient } from "@/lib/supabase/server";

export type QuickAddContext = {
  me: string;
  members: Member[];
  categories: BoardCategory[];
  /** Recent tasks, newest first: the parser's «last use» for categories. */
  history: { title: string; categoryId: string | null }[];
  defaultRemindMinutes: number | null;
};

/** What the quick-add sheet needs to parse, loaded fresh when it opens. */
export async function loadQuickAdd(): Promise<QuickAddContext> {
  const [user, { active }] = await Promise.all([getUser(), getActiveGroup()]);
  const supabase = await createClient();
  const [members, categories, history, prefs] = await Promise.all([
    getMembers(active.id),
    supabase.from("categories").select("id, name, color").eq("group_id", active.id).order("position"),
    supabase
      .from("tasks")
      .select("title, category_id")
      .eq("group_id", active.id)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.from("notification_prefs").select("default_remind_minutes").eq("user_id", user.id).maybeSingle(),
  ]);

  return {
    me: user.id,
    members,
    categories: (categories.data ?? []).map((c) => ({ id: c.id, name: c.name, color: c.color as CategoryColor })),
    history: (history.data ?? []).map((t) => ({ title: t.title, categoryId: t.category_id })),
    // No preferences saved yet: 30 minutes (the default in notification_prefs).
    defaultRemindMinutes: prefs.data ? prefs.data.default_remind_minutes : 30,
  };
}

const taskSchema = z.object({
  title: z.string().trim().min(1, "Escribe qué hay que hacer.").max(200),
  assigneeId: z.uuid(),
  categoryId: z.uuid().nullable(),
  dueAt: z.iso.datetime({ offset: true }).nullable(),
  allDay: z.boolean(),
  repeatRule: z.enum(REPEAT_RULES).nullable(),
  remindMinutes: z.number().int().min(0).max(60 * 24 * 7).nullable(),
});

export type NewTask = z.input<typeof taskSchema>;

/** Creates a task in the active group (only after the person confirms in the sheet). */
export async function createTask(task: NewTask): Promise<{ error?: string }> {
  const input = taskSchema.safeParse(task);
  if (!input.success) return { error: input.error.issues[0]?.message ?? "Revisa la tarea." };
  const t = input.data;

  const { active } = await getActiveGroup();
  const supabase = await createClient();
  const { error } = await supabase.from("tasks").insert({
    group_id: active.id,
    title: t.title,
    assignee_id: t.assigneeId,
    category_id: t.categoryId,
    due_at: t.dueAt,
    all_day: t.allDay,
    repeat_rule: t.repeatRule,
    remind_minutes: t.remindMinutes,
  });
  if (error) return { error: "No se ha podido crear la tarea. Vuelve a probar." };

  refreshAllScreens();
  return {};
}
