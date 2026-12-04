import { cache } from "react";
import type { BoardCategory, BoardTask } from "@/lib/board";
import type { CategoryColor } from "@/lib/colors";
import { getMembers, type Member } from "@/lib/groups";
import { createClient } from "@/lib/supabase/server";

export type BoardData = {
  tasks: BoardTask[];
  categories: BoardCategory[];
  members: Member[];
};

/** Everything the task list needs for one group, in one round of queries. */
export const getBoardData = cache(async (groupId: string): Promise<BoardData> => {
  const supabase = await createClient();
  const [tasks, categories, members] = await Promise.all([
    supabase
      .from("tasks")
      .select("id, title, assignee_id, category_id, due_at, all_day, done_at, task_steps(done)")
      .eq("group_id", groupId),
    supabase
      .from("categories")
      .select("id, name, color")
      .eq("group_id", groupId)
      .order("position")
      .order("created_at"),
    getMembers(groupId),
  ]);
  if (tasks.error) throw tasks.error;
  if (categories.error) throw categories.error;

  return {
    tasks: tasks.data.map((t) => ({
      id: t.id,
      title: t.title,
      assigneeId: t.assignee_id,
      categoryId: t.category_id,
      dueAt: t.due_at,
      allDay: t.all_day,
      doneAt: t.done_at,
      stepsDone: t.task_steps.filter((s) => s.done).length,
      stepsTotal: t.task_steps.length,
    })),
    categories: categories.data.map((c) => ({ id: c.id, name: c.name, color: c.color as CategoryColor })),
    members,
  };
});
