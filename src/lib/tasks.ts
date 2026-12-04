import { cache } from "react";
import { z } from "zod";
import type { BoardCategory, BoardTask } from "@/lib/board";
import type { CategoryColor } from "@/lib/colors";
import { getMembers, type Member } from "@/lib/groups";
import type { RepeatRule } from "@/lib/recurrence";
import type { SummaryTask } from "@/lib/insights";
import { shiftDays, weekRange } from "@/lib/timeline";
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

export type TaskDetail = {
  id: string;
  title: string;
  assigneeId: string;
  categoryId: string | null;
  dueAt: string | null;
  allDay: boolean;
  repeatRule: RepeatRule | null;
  remindMinutes: number | null;
  doneAt: string | null;
  steps: { id: string; text: string; done: boolean }[];
  comments: { id: string; userId: string; body: string; createdAt: string }[];
};

/** One task of the group with its steps and comments, or null if it doesn't exist (or isn't mine to see). */
export async function getTaskDetail(taskId: string, groupId: string): Promise<TaskDetail | null> {
  if (!z.uuid().safeParse(taskId).success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .select(
      "id, title, assignee_id, category_id, due_at, all_day, repeat_rule, remind_minutes, done_at, task_steps(id, text, done, position), task_comments(id, user_id, body, created_at)",
    )
    .eq("id", taskId)
    .eq("group_id", groupId)
    .order("position", { referencedTable: "task_steps" })
    .order("created_at", { referencedTable: "task_comments" })
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;

  return {
    id: data.id,
    title: data.title,
    assigneeId: data.assignee_id,
    categoryId: data.category_id,
    dueAt: data.due_at,
    allDay: data.all_day,
    repeatRule: data.repeat_rule as RepeatRule | null,
    remindMinutes: data.remind_minutes,
    doneAt: data.done_at,
    steps: data.task_steps.map((s) => ({ id: s.id, text: s.text, done: s.done })),
    comments: data.task_comments.map((c) => ({ id: c.id, userId: c.user_id, body: c.body, createdAt: c.created_at })),
  };
}

export type TimelineTask = BoardTask & { dueAt: string; repeatRule: RepeatRule | null };

export type TimelineData = {
  tasks: TimelineTask[];
  categories: BoardCategory[];
  members: Member[];
};

/** Dated tasks of one week (Monday to Sunday, Madrid time). */
export async function getTimelineData(groupId: string, monday: string): Promise<TimelineData> {
  const { from, to } = weekRange(monday);
  const supabase = await createClient();
  const [tasks, categories, members] = await Promise.all([
    supabase
      .from("tasks")
      .select("id, title, assignee_id, category_id, due_at, all_day, done_at, repeat_rule, task_steps(done)")
      .eq("group_id", groupId)
      .gte("due_at", from)
      .lt("due_at", to),
    supabase.from("categories").select("id, name, color").eq("group_id", groupId).order("position"),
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
      dueAt: t.due_at!,
      allDay: t.all_day,
      doneAt: t.done_at,
      repeatRule: t.repeat_rule as RepeatRule | null,
      stepsDone: t.task_steps.filter((s) => s.done).length,
      stepsTotal: t.task_steps.length,
    })),
    categories: categories.data.map((c) => ({ id: c.id, name: c.name, color: c.color as CategoryColor })),
    members,
  };
}

export type SummaryData = {
  /** Tasks due from 3 weeks before `monday` to the end of its week. */
  tasks: SummaryTask[];
  /** All pending tasks of the group (any date), for the load insight. */
  open: SummaryTask[];
  categories: BoardCategory[];
  members: Member[];
};

/** What «Resumen» needs for one week (and the 3 before it, for the insights). */
export async function getSummaryData(groupId: string, monday: string): Promise<SummaryData> {
  const from = weekRange(shiftDays(monday, -21)).from;
  const to = weekRange(monday).to;
  const fields = "id, title, assignee_id, category_id, due_at, all_day, done_at";
  const supabase = await createClient();
  const [tasks, open, categories, members] = await Promise.all([
    supabase.from("tasks").select(fields).eq("group_id", groupId).gte("due_at", from).lt("due_at", to),
    supabase.from("tasks").select(fields).eq("group_id", groupId).is("done_at", null),
    supabase.from("categories").select("id, name, color").eq("group_id", groupId).order("position"),
    getMembers(groupId),
  ]);
  if (tasks.error) throw tasks.error;
  if (open.error) throw open.error;
  if (categories.error) throw categories.error;

  const map = (t: NonNullable<typeof tasks.data>[number]): SummaryTask => ({
    id: t.id,
    title: t.title,
    assigneeId: t.assignee_id,
    categoryId: t.category_id,
    dueAt: t.due_at,
    allDay: t.all_day,
    doneAt: t.done_at,
  });
  return {
    tasks: tasks.data.map(map),
    open: open.data.map(map),
    categories: categories.data.map((c) => ({ id: c.id, name: c.name, color: c.color as CategoryColor })),
    members,
  };
}
