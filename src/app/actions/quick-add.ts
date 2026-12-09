"use server";

import { z } from "zod";
import type { BoardCategory } from "@/lib/board";
import type { CategoryColor } from "@/lib/colors";
import { getUser } from "@/lib/auth";
import { getActiveGroup, getMembers, type Member } from "@/lib/groups";
import { taskChangeDrafts } from "@/lib/notify";
import { groupContext, saveDrafts, snapshot } from "@/lib/notify-server";
import { fromPbMinutes, toPbDate, toPbMinutes } from "@/lib/pb/convert";
import { pbId } from "@/lib/pb/ids";
import { createClient } from "@/lib/pb/server";
import type { CategoryRecord, PrefsRecord, TaskRecord } from "@/lib/pb/types";
import { REPEAT_RULES } from "@/lib/recurrence";
import { refreshAllScreens } from "@/lib/revalidate";

export type QuickAddContext = {
  me: string;
  members: Member[];
  categories: BoardCategory[];
  /** Recent tasks, newest first: the parser's «last use» for categories. */
  history: { title: string; categoryId: string | null }[];
  defaultRemindMinutes: number | null;
};

/** What the quick-add sheet needs to parse, loaded fresh when it opens. */
export async function loadQuickAdd(groupId: string): Promise<QuickAddContext> {
  const [user, { active }, pb] = await Promise.all([getUser(), getActiveGroup(pbId.parse(groupId)), createClient()]);
  const inGroup = pb.filter("group = {:group}", { group: active.id });
  const [members, categories, history, prefs] = await Promise.all([
    getMembers(active.id),
    pb.collection("categories").getFullList<CategoryRecord>({ filter: inGroup, sort: "position,created" }),
    pb.collection("tasks").getList<Pick<TaskRecord, "title" | "category">>(1, 200, {
      filter: inGroup,
      sort: "-created",
      fields: "title,category",
      skipTotal: true,
    }),
    pb
      .collection("notification_prefs")
      .getList<PrefsRecord>(1, 1, { filter: pb.filter("user = {:user}", { user: user.id }), skipTotal: true }),
  ]);
  const myPrefs = prefs.items[0];

  return {
    me: user.id,
    members,
    categories: categories.map((c) => ({ id: c.id, name: c.name, color: c.color as CategoryColor })),
    history: history.items.map((t) => ({ title: t.title, categoryId: t.category || null })),
    // No preferences saved yet: 30 minutes.
    defaultRemindMinutes: myPrefs ? fromPbMinutes(myPrefs.default_remind_minutes) : 30,
  };
}

const taskSchema = z.object({
  title: z.string().trim().min(1, "Escribe qué hay que hacer.").max(200),
  assigneeId: pbId,
  categoryId: pbId.nullable(),
  dueAt: z.iso.datetime({ offset: true }).nullable(),
  allDay: z.boolean(),
  repeatRule: z.enum(REPEAT_RULES).nullable(),
  remindMinutes: z.number().int().min(0).max(60 * 24 * 7).nullable(),
  points: z.union([z.literal(1), z.literal(3), z.literal(5)]).default(1),
});

export type NewTask = z.input<typeof taskSchema>;

/** Creates a task in that group (only after the person confirms in the sheet). */
export async function createTask(groupId: string, task: NewTask): Promise<{ error?: string }> {
  const input = taskSchema.safeParse(task);
  if (!input.success) return { error: input.error.issues[0]?.message ?? "Revisa la tarea." };
  const t = input.data;

  const [user, { active }, pb] = await Promise.all([getUser(), getActiveGroup(pbId.parse(groupId)), createClient()]);
  try {
    const created = await pb.collection("tasks").create<TaskRecord>({
      group: active.id,
      title: t.title,
      assignee: t.assigneeId,
      category: t.categoryId ?? "",
      due_at: toPbDate(t.dueAt),
      all_day: t.allDay,
      repeat_rule: t.repeatRule ?? "",
      remind_minutes: toPbMinutes(t.remindMinutes),
      points: t.points,
      created_by: user.id,
    });
    if (created.assignee !== user.id) {
      const { members, actorName } = await groupContext(pb, active.id, user.id);
      await saveDrafts(
        taskChangeDrafts({ before: null, after: snapshot(created), actor: { id: user.id, name: actorName }, members }),
      );
    }
  } catch {
    return { error: "No se ha podido crear la tarea. Vuelve a probar." };
  }

  refreshAllScreens();
  return {};
}
