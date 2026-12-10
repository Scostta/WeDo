import { cache } from "react";
import type PocketBase from "pocketbase";
import type { BoardCategory, BoardTask } from "@/lib/board";
import type { CategoryColor } from "@/lib/colors";
import { getMembers, type Member } from "@/lib/groups";
import type { SummaryTask } from "@/lib/insights";
import { fromPbDate, fromPbMinutes } from "@/lib/pb/convert";
import { pbId } from "@/lib/pb/ids";
import { createClient, isNotFound } from "@/lib/pb/server";
import type { CategoryRecord, CommentRecord, StepRecord, TaskRecord } from "@/lib/pb/types";
import type { RepeatRule } from "@/lib/recurrence";
import { shiftDays, weekRange } from "@/lib/timeline";

export type BoardData = {
  tasks: BoardTask[];
  categories: BoardCategory[];
  members: Member[];
};

const TASK_FIELDS = "id,title,assignee,category,due_at,all_day,done_at,repeat_rule,points";

function toSummaryTask(t: Pick<TaskRecord, "id" | "title" | "assignee" | "category" | "due_at" | "all_day" | "done_at">) {
  return {
    id: t.id,
    title: t.title,
    assigneeId: t.assignee || null,
    categoryId: t.category || null,
    dueAt: fromPbDate(t.due_at),
    allDay: t.all_day,
    doneAt: fromPbDate(t.done_at),
  } satisfies SummaryTask;
}

/** The group's categories, in the order of the editor. */
export async function getCategories(groupId: string, client?: PocketBase): Promise<BoardCategory[]> {
  const pb = client ?? (await createClient());
  const list = await pb.collection("categories").getFullList<CategoryRecord>({
    filter: pb.filter("group = {:groupId}", { groupId }),
    sort: "position,created",
    fields: "id,name,color",
  });
  return list.map((c) => ({ id: c.id, name: c.name, color: c.color as CategoryColor }));
}

/** Done/total steps per task, for the tasks matching `taskFilter` (e.g. «task.group = …»). */
async function stepCounts(taskFilter: string, client?: PocketBase) {
  const pb = client ?? (await createClient());
  const steps = await pb
    .collection("task_steps")
    .getFullList<Pick<StepRecord, "task" | "done">>({ filter: taskFilter, fields: "task,done" });
  const counts = new Map<string, { done: number; total: number }>();
  for (const s of steps) {
    const c = counts.get(s.task) ?? { done: 0, total: 0 };
    c.total++;
    if (s.done) c.done++;
    counts.set(s.task, c);
  }
  return counts;
}

/** Everything the task list needs for one group, in one round of queries. */
export const getBoardData = cache(async (groupId: string, client?: PocketBase): Promise<BoardData> => {
  const pb = client ?? (await createClient());
  const [tasks, steps, categories, members] = await Promise.all([
    pb
      .collection("tasks")
      .getFullList<TaskRecord>({ filter: pb.filter("group = {:groupId}", { groupId }), fields: TASK_FIELDS }),
    stepCounts(pb.filter("task.group = {:groupId}", { groupId }), pb),
    getCategories(groupId, pb),
    getMembers(groupId, pb),
  ]);

  return {
    tasks: tasks.map((t) => ({
      ...toSummaryTask(t),
      stepsDone: steps.get(t.id)?.done ?? 0,
      stepsTotal: steps.get(t.id)?.total ?? 0,
      points: t.points || 1,
    })),
    categories,
    members,
  };
});

export type TaskDetail = {
  id: string;
  title: string;
  /** null: unassigned. */
  assigneeId: string | null;
  categoryId: string | null;
  dueAt: string | null;
  allDay: boolean;
  repeatRule: RepeatRule | null;
  remindMinutes: number | null;
  /** 1, 3 or 5. */
  points: number;
  doneAt: string | null;
  steps: { id: string; text: string; done: boolean }[];
  comments: { id: string; userId: string; body: string; createdAt: string }[];
};

/** One task of the group with its steps and comments, or null if it doesn't exist (or isn't mine to see). */
export async function getTaskDetail(taskId: string, groupId: string, client?: PocketBase): Promise<TaskDetail | null> {
  if (!pbId.safeParse(taskId).success) return null;
  const pb = client ?? (await createClient());
  let task: TaskRecord;
  try {
    task = await pb.collection("tasks").getOne<TaskRecord>(taskId);
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
  if (task.group !== groupId) return null;

  const ofTask = pb.filter("task = {:taskId}", { taskId });
  const [steps, comments] = await Promise.all([
    pb.collection("task_steps").getFullList<StepRecord>({ filter: ofTask, sort: "position,id" }),
    pb.collection("task_comments").getFullList<CommentRecord>({ filter: ofTask, sort: "created,id" }),
  ]);

  return {
    id: task.id,
    title: task.title,
    assigneeId: task.assignee || null,
    categoryId: task.category || null,
    dueAt: fromPbDate(task.due_at),
    allDay: task.all_day,
    repeatRule: task.repeat_rule || null,
    remindMinutes: fromPbMinutes(task.remind_minutes),
    points: task.points || 1,
    doneAt: fromPbDate(task.done_at),
    steps: steps.map((s) => ({ id: s.id, text: s.text, done: s.done })),
    comments: comments.map((c) => ({ id: c.id, userId: c.user, body: c.body, createdAt: fromPbDate(c.created)! })),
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
  const pb = await createClient();
  const inWeek = pb.filter("group = {:groupId} && due_at >= {:from} && due_at < {:to}", {
    groupId,
    from: new Date(from),
    to: new Date(to),
  });
  const [tasks, steps, categories, members] = await Promise.all([
    pb.collection("tasks").getFullList<TaskRecord>({ filter: inWeek, fields: TASK_FIELDS }),
    stepCounts(
      pb.filter("task.group = {:groupId} && task.due_at >= {:from} && task.due_at < {:to}", {
        groupId,
        from: new Date(from),
        to: new Date(to),
      }),
    ),
    getCategories(groupId),
    getMembers(groupId),
  ]);

  return {
    tasks: tasks.map((t) => ({
      ...toSummaryTask(t),
      dueAt: fromPbDate(t.due_at)!,
      repeatRule: t.repeat_rule || null,
      stepsDone: steps.get(t.id)?.done ?? 0,
      stepsTotal: steps.get(t.id)?.total ?? 0,
      points: t.points || 1,
    })),
    categories,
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
export async function getSummaryData(groupId: string, monday: string, client?: PocketBase): Promise<SummaryData> {
  const from = weekRange(shiftDays(monday, -21)).from;
  const to = weekRange(monday).to;
  const fields = "id,title,assignee,category,due_at,all_day,done_at";
  const pb = client ?? (await createClient());
  const [tasks, open, categories, members] = await Promise.all([
    pb.collection("tasks").getFullList<TaskRecord>({
      filter: pb.filter("group = {:groupId} && due_at >= {:from} && due_at < {:to}", {
        groupId,
        from: new Date(from),
        to: new Date(to),
      }),
      fields,
    }),
    pb
      .collection("tasks")
      .getFullList<TaskRecord>({ filter: pb.filter('group = {:groupId} && done_at = ""', { groupId }), fields }),
    getCategories(groupId, pb),
    getMembers(groupId, pb),
  ]);

  return { tasks: tasks.map(toSummaryTask), open: open.map(toSummaryTask), categories, members };
}
