import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type PocketBase from "pocketbase";
import { z } from "zod";
import { addCommentAs, createTaskAs, setTaskDoneAs, updateTaskAs, type Actor, type TaskFields } from "@/lib/core/tasks";
import { formatWhen, localDate } from "@/lib/dates";
import { getMembers, type Member } from "@/lib/groups";
import { weeklyRecap } from "@/lib/insights";
import { fromPbDate, fromPbMinutes } from "@/lib/pb/convert";
import type { GroupRecord, MemberRecord, PointEventRecord, PrefsRecord, RedemptionRecord, RewardRecord, TaskRecord } from "@/lib/pb/types";
import { parseQuickAdd } from "@/lib/parse";
import { balanceOf, isPoints, pointsLabel, type Points } from "@/lib/points";
import { isForMe, progress, weekPoints } from "@/lib/rewards";
import { getWeekPointsByPerson } from "@/lib/rewards-server";
import { getBoardData, getSummaryData, getTaskDetail } from "@/lib/tasks";
import { isDay, weekStart } from "@/lib/timeline";
import { filterTasks, findAssignee, findByName, isNobody, NOBODY, taskView, type TaskFilter } from "./format";

/**
 * WeDo's MCP server for Claude: one per request (stateless), acting as the
 * person behind the OAuth token. Everything goes through their PocketBase
 * client, so the API rules decide; the writes share lib/core/tasks with the app.
 */

export const INSTRUCTIONS = `WeDo is a shared to-do app for small groups (a home, a family, a trip): tasks are assigned to people, have dates, categories and points (1, 3 or 5) that can be redeemed for the group's rewards.
The person talking to you is a member; they usually speak Spanish: answer in Spanish.
Times are Europe/Madrid. If they have several groups and don't say which, use list_groups first or ask.
To add a task, pass their own words to create_task (it understands «Marcos bajar la basura mañana a las 21h, 3 puntos») and tell them what was understood.
Never invent task ids: get them from list_tasks or get_task.`;

type Ctx = Actor & { now: Date };

type MyGroup = { id: string; name: string; myName: string; role: string; confirmPoints: boolean };

const ok = (data: unknown): CallToolResult => ({ content: [{ type: "text", text: JSON.stringify(data, null, 1) }] });
const fail = (message: string): CallToolResult => ({ isError: true, content: [{ type: "text", text: message }] });

/** PocketBase refusals, in words Claude can relay. */
function pbError(error: unknown, action: string): CallToolResult {
  const status = (error as { status?: number }).status ?? 0;
  if (status === 404) return fail("Not found, or not visible to this person. Get ids from list_tasks.");
  if (status === 400) {
    return fail(
      `WeDo refused to ${action}. A done task keeps its points and assignee (reopen it first); the assignee must be in the group; points are 1, 3 or 5.`,
    );
  }
  if (status === 403) return fail(`This person isn't allowed to ${action}.`);
  console.error(`mcp ${action} failed`, error);
  return fail(`Something went wrong trying to ${action}. Try again.`);
}

async function myGroups(pb: PocketBase, userId: string): Promise<MyGroup[]> {
  const rows = await pb.collection("group_members").getFullList<MemberRecord & { expand?: { group?: GroupRecord } }>({
    filter: pb.filter("user = {:user}", { user: userId }),
    expand: "group",
    sort: "created",
  });
  return rows
    .filter((m) => m.expand?.group)
    .map((m) => ({
      id: m.group,
      name: m.expand!.group!.name,
      myName: m.display_name,
      role: m.role,
      confirmPoints: m.expand!.group!.confirm_points,
    }));
}

/** The group the tool is about: named (or by id), or my only one. */
async function pickGroup(ctx: Ctx, query: string | undefined) {
  const groups = await myGroups(ctx.pb, ctx.userId);
  if (groups.length === 0) return { ok: false as const, error: "This person isn't in any group yet." };
  if (!query) {
    if (groups.length === 1) return { ok: true as const, item: groups[0]! };
    return { ok: false as const, error: `Several groups: ${groups.map((g) => g.name).join(", ")}. Say which (group).` };
  }
  return findByName(groups, query, "groups");
}

const people = (members: Member[]) => members.map((m) => ({ id: m.userId, name: m.displayName }));
const nameOf = (members: Member[]) => (userId: string | null) =>
  userId ? (members.find((m) => m.userId === userId)?.displayName ?? "Someone") : `${NOBODY} (unassigned: whoever completes it takes it)`;

/** My points in a group (the group's members see everyone's events: filter by me). */
async function myBalance(pb: PocketBase, groupId: string, userId: string) {
  const events = await pb.collection("point_events").getFullList<Pick<PointEventRecord, "delta" | "reason" | "created">>({
    filter: pb.filter("group = {:group} && user = {:user}", { group: groupId, user: userId }),
    fields: "delta,reason,created",
  });
  return { balance: balanceOf(events), events };
}

/** The task (as me), with its group's members and categories. */
async function loadTask(ctx: Ctx, taskId: string) {
  const task = await ctx.pb.collection("tasks").getOne<TaskRecord>(taskId);
  const board = await getBoardData(task.group, ctx.pb);
  return { task, board };
}

const view = (t: TaskRecord, board: Awaited<ReturnType<typeof getBoardData>>, ctx: Ctx) =>
  taskView(
    {
      id: t.id,
      title: t.title,
      assigneeId: t.assignee || null,
      categoryId: t.category || null,
      dueAt: fromPbDate(t.due_at),
      allDay: t.all_day,
      doneAt: fromPbDate(t.done_at),
      points: t.points || 1,
    },
    { name: nameOf(board.members), categories: board.categories, me: ctx.userId, now: ctx.now },
  );

const READ = { readOnlyHint: true, destructiveHint: false, openWorldHint: false } as const;
const WRITE = { readOnlyHint: false, destructiveHint: false, openWorldHint: false } as const;

const groupArg = z.string().max(100).optional().describe("Group name or id. Optional if the person has only one group.");
const taskIdArg = z.string().regex(/^[a-z0-9]{15}$/).describe("Task id (from list_tasks).");
const pointsArg = z.union([z.literal(1), z.literal(3), z.literal(5)]);

export function createWedoServer(ctx: Ctx): McpServer {
  const server = new McpServer({ name: "wedo", title: "WeDo", version: "1.0.0" }, { instructions: INSTRUCTIONS });

  server.registerTool(
    "list_groups",
    {
      title: "Mis grupos",
      description: "The person's groups: members (and who hasn't joined yet), pending tasks per person and the person's points in each.",
      annotations: READ,
    },
    async () => {
      const groups = await myGroups(ctx.pb, ctx.userId);
      return ok(
        await Promise.all(
          groups.map(async (g) => {
            const [members, { balance }] = await Promise.all([getMembers(g.id, ctx.pb), myBalance(ctx.pb, g.id, ctx.userId)]);
            return {
              id: g.id,
              name: g.name,
              me: g.myName,
              my_role: g.role,
              my_points: balance,
              members: members.map((m) => ({ name: m.displayName, joined: m.joined, admin: m.role === "admin", pending: m.pendingCount })),
            };
          }),
        ),
      );
    },
  );

  server.registerTool(
    "list_tasks",
    {
      title: "Ver tareas",
      description: "Tasks of a group, soonest first. Filter by status, person, day and category.",
      inputSchema: {
        group: groupArg,
        status: z.enum(["pending", "done", "overdue", "all"]).default("pending"),
        assignee: z
          .string()
          .max(60)
          .optional()
          .describe('"me", a person\'s name, "nobody" for unassigned tasks, or omit for everyone.'),
        when: z.enum(["any", "today", "tomorrow", "this_week", "no_date"]).default("any"),
        category: z.string().max(60).optional().describe("Category name."),
        limit: z.number().int().min(1).max(100).default(50),
      },
      annotations: READ,
    },
    async ({ group, status, assignee, when, category, limit }) => {
      const g = await pickGroup(ctx, group);
      if (!g.ok) return fail(g.error);
      const board = await getBoardData(g.item.id, ctx.pb);
      let assigneeId: string | null = null;
      if (assignee && isNobody(assignee)) assigneeId = NOBODY;
      else if (assignee && assignee.toLowerCase() !== "me") {
        const who = findByName(people(board.members), assignee, "people");
        if (!who.ok) return fail(who.error);
        assigneeId = who.item.id;
      } else if (assignee) assigneeId = ctx.userId;
      let categoryId: string | null = null;
      if (category) {
        const c = findByName(board.categories, category, "categories");
        if (!c.ok) return fail(c.error);
        categoryId = c.item.id;
      }
      const filter: TaskFilter = { status, assigneeId, when, categoryId };
      const found = filterTasks(board.tasks, filter, ctx.now);
      return ok({
        group: g.item.name,
        count: found.length,
        tasks: found
          .slice(0, limit)
          .map((t) => taskView(t, { name: nameOf(board.members), categories: board.categories, me: ctx.userId, now: ctx.now })),
      });
    },
  );

  server.registerTool(
    "get_task",
    {
      title: "Ver una tarea",
      description: "One task with its steps and comments.",
      inputSchema: { task_id: taskIdArg },
      annotations: READ,
    },
    async ({ task_id }) => {
      try {
        const { task, board } = await loadTask(ctx, task_id);
        const detail = await getTaskDetail(task.id, task.group, ctx.pb);
        const name = nameOf(board.members);
        return ok({
          ...view(task, board, ctx),
          repeat: task.repeat_rule || null,
          remind_minutes_before: fromPbMinutes(task.remind_minutes),
          steps: detail?.steps.map((s) => ({ text: s.text, done: s.done })) ?? [],
          comments: detail?.comments.map((c) => ({ by: name(c.userId), text: c.body, at: formatWhen(c.createdAt, false, ctx.now) })) ?? [],
        });
      } catch (error) {
        return pbError(error, "read the task");
      }
    },
  );

  server.registerTool(
    "weekly_summary",
    {
      title: "Resumen de la semana",
      description: "A week's recap (Monday to Sunday): done/total and points earned per person (in the group's order, not a ranking), per category, overdue and what's left; plus the person's own points that week.",
      inputSchema: {
        group: groupArg,
        week: z.string().optional().describe("Any day of the week as YYYY-MM-DD. Default: this week."),
      },
      annotations: READ,
    },
    async ({ group, week }) => {
      const g = await pickGroup(ctx, group);
      if (!g.ok) return fail(g.error);
      const monday = weekStart(week && isDay(week) ? week : localDate(ctx.now));
      const [data, { events }, points] = await Promise.all([
        getSummaryData(g.item.id, monday, ctx.pb),
        myBalance(ctx.pb, g.item.id, ctx.userId),
        getWeekPointsByPerson(g.item.id, monday, ctx.pb),
      ]);
      const recap = weeklyRecap(data.tasks, data.members, data.categories, monday, ctx.now);
      const name = nameOf(data.members);
      return ok({
        group: g.item.name,
        week_from: monday,
        done: recap.done,
        total: recap.total,
        remaining: recap.remaining,
        overdue: recap.overdue,
        vs_previous_week: recap.delta,
        by_person: recap.byPerson.map((p) => ({ name: p.name, done: p.done, total: p.total, points: points.get(p.userId) ?? 0 })),
        by_category: recap.byCategory.map((c) => ({ name: c.name, done: c.done, total: c.total })),
        missing: recap.missing.map((t) => ({
          id: t.id,
          title: t.title,
          assignee: name(t.assigneeId),
          due: t.dueAt ? formatWhen(t.dueAt, t.allDay, ctx.now) : null,
        })),
        my_points_this_week: weekPoints(events, monday),
      });
    },
  );

  server.registerTool(
    "my_rewards",
    {
      title: "Mis puntos y premios",
      description: "The person's points in a group, the group's rewards (how many points are missing for each) and what's waiting to be delivered. Only the person's own points: there's no ranking.",
      inputSchema: { group: groupArg },
      annotations: READ,
    },
    async ({ group }) => {
      const g = await pickGroup(ctx, group);
      if (!g.ok) return fail(g.error);
      const inGroup = ctx.pb.filter("group = {:group}", { group: g.item.id });
      const [{ balance }, rewards, pending, members] = await Promise.all([
        myBalance(ctx.pb, g.item.id, ctx.userId),
        ctx.pb.collection("rewards").getFullList<RewardRecord>({ filter: `${inGroup} && archived = false`, sort: "cost" }),
        ctx.pb.collection("reward_redemptions").getFullList<RedemptionRecord>({ filter: `${inGroup} && status = "pending"` }),
        getMembers(g.item.id, ctx.pb),
      ]);
      const name = nameOf(members);
      return ok({
        group: g.item.name,
        my_points: balance,
        rewards: rewards.map((r) => {
          const mine = isForMe({ onlyFor: r.only_for || null }, ctx.userId);
          const p = progress(balance, r.cost);
          return {
            title: r.title,
            cost: r.cost,
            for: r.only_for ? name(r.only_for) : "everyone",
            repeatable: r.repeatable,
            ...(mine ? { can_redeem: p.canRedeem, missing: p.missing } : {}),
          };
        }),
        waiting_to_be_delivered: pending.map((r) => ({ title: r.title, redeemed_by: name(r.user), points: r.cost })),
      });
    },
  );

  server.registerTool(
    "create_task",
    {
      title: "Crear tarea",
      description:
        "Creates a task from the person's own words in Spanish, as WeDo's quick add does: person, date and time, reminder, category and points are understood from the text («Lucía regar las plantas mañana a las 20h, 3 puntos»). The optional fields override what was understood. Returns the task created.",
      inputSchema: {
        group: groupArg,
        text: z.string().trim().min(1).max(300).describe("The task in the person's words."),
        assignee: z
          .string()
          .max(60)
          .optional()
          .describe(
            'A person\'s name, or "nobody" to leave it unassigned (overrides the text; «sin asignar» in the text works too). Default: whoever the text names, else me.',
          ),
        due_at: z.string().datetime({ offset: true }).optional().describe("ISO date-time (overrides the text)."),
        all_day: z.boolean().optional(),
        category: z.string().max(60).optional().describe("An existing category name (overrides the text)."),
        points: pointsArg.optional().describe("1 normal, 3 big, 5 very big (overrides the text)."),
      },
      annotations: WRITE,
    },
    async ({ group, text, assignee, due_at, all_day, category, points }) => {
      const g = await pickGroup(ctx, group);
      if (!g.ok) return fail(g.error);
      const board = await getBoardData(g.item.id, ctx.pb);
      const [history, prefs] = await Promise.all([
        ctx.pb.collection("tasks").getList<Pick<TaskRecord, "title" | "category">>(1, 200, {
          filter: ctx.pb.filter("group = {:group}", { group: g.item.id }),
          sort: "-created",
          fields: "title,category",
          skipTotal: true,
        }),
        ctx.pb
          .collection("notification_prefs")
          .getList<PrefsRecord>(1, 1, { filter: ctx.pb.filter("user = {:user}", { user: ctx.userId }), skipTotal: true }),
      ]);
      const parsed = parseQuickAdd(text, {
        now: ctx.now,
        me: ctx.userId,
        members: people(board.members),
        categories: board.categories.map((c) => ({ id: c.id, name: c.name })),
        history: history.items.map((t) => ({ title: t.title, categoryId: t.category || null })),
        defaultRemindMinutes: prefs.items[0] ? fromPbMinutes(prefs.items[0].default_remind_minutes) : 30,
      });
      if (!parsed.title) return fail("There's no task title in that text.");

      const fields: TaskFields = {
        title: parsed.title,
        assigneeId: parsed.assigneeId,
        categoryId: parsed.categoryId,
        dueAt: parsed.dueAt,
        allDay: parsed.allDay,
        repeatRule: parsed.repeatRule,
        remindMinutes: parsed.remindMinutes,
        points: parsed.points,
      };
      if (assignee) {
        const who = findAssignee(people(board.members), assignee);
        if (!who.ok) return fail(who.error);
        fields.assigneeId = who.item?.id ?? null;
      }
      if (category) {
        const c = findByName(board.categories, category, "categories");
        if (!c.ok) return fail(c.error);
        fields.categoryId = c.item.id;
      }
      if (due_at) fields.dueAt = new Date(due_at).toISOString();
      if (all_day !== undefined) fields.allDay = all_day;
      if (points && isPoints(points)) fields.points = points as Points;

      try {
        const created = await createTaskAs(ctx, g.item.id, fields);
        return ok({ created: view(created, board, ctx), group: g.item.name });
      } catch (error) {
        return pbError(error, "create the task");
      }
    },
  );

  const setDone = (done: boolean) => async ({ task_id }: { task_id: string }) => {
    try {
      const { task, board } = await loadTask(ctx, task_id);
      const after = await setTaskDoneAs(ctx, task.id, done);
      const groups = await myGroups(ctx.pb, ctx.userId);
      const confirm = groups.find((gr) => gr.id === task.group)?.confirmPoints ?? false;
      // Completing an unassigned task takes it: the points go to whoever has it now.
      const who = nameOf(board.members)(after.assignee || null);
      const points = pointsLabel(task.points || 1);
      return ok({
        task: view(after, board, ctx),
        points: !done
          ? `The points it gave were taken back from ${who}.`
          : confirm
            ? `${points} for ${who} once someone else in the group confirms it.`
            : `+${points} for ${who}.`,
      });
    } catch (error) {
      return pbError(error, done ? "complete the task" : "reopen the task");
    }
  };

  server.registerTool(
    "complete_task",
    {
      title: "Completar tarea",
      description:
        "Marks a task as done: its points go to its assignee (an unassigned task becomes the person's own; if the group confirms tasks, once someone else confirms). A repeating task creates its next occurrence.",
      inputSchema: { task_id: taskIdArg },
      annotations: { ...WRITE, idempotentHint: true },
    },
    setDone(true),
  );

  server.registerTool(
    "reopen_task",
    {
      title: "Desmarcar tarea",
      description: "Marks a done task as pending again (its points are taken back).",
      inputSchema: { task_id: taskIdArg },
      annotations: { ...WRITE, idempotentHint: true },
    },
    setDone(false),
  );

  server.registerTool(
    "update_task",
    {
      title: "Cambiar tarea",
      description: "Changes a task's title, assignee, date, category, points or reminder. A done task keeps its assignee and points (reopen it first).",
      inputSchema: {
        task_id: taskIdArg,
        title: z.string().trim().min(1).max(200).optional(),
        assignee: z.string().max(60).optional().describe('A person\'s name, or "nobody" to unassign it.'),
        due_at: z.union([z.string().datetime({ offset: true }), z.literal("none")]).optional().describe('ISO date-time, or "none" to remove the date.'),
        all_day: z.boolean().optional(),
        category: z.string().max(60).optional().describe('A category name, or "none".'),
        points: pointsArg.optional(),
        remind_minutes_before: z.number().int().min(-1).max(10080).optional().describe("-1: no reminder."),
      },
      annotations: { ...WRITE, idempotentHint: true },
    },
    async ({ task_id, title, assignee, due_at, all_day, category, points, remind_minutes_before }) => {
      try {
        const { task, board } = await loadTask(ctx, task_id);
        const patch: Partial<TaskFields> = {};
        if (title) patch.title = title;
        if (assignee) {
          const who = findAssignee(people(board.members), assignee);
          if (!who.ok) return fail(who.error);
          patch.assigneeId = who.item?.id ?? null;
        }
        if (due_at) patch.dueAt = due_at === "none" ? null : new Date(due_at).toISOString();
        if (all_day !== undefined) patch.allDay = all_day;
        if (category) {
          if (category.toLowerCase() === "none") patch.categoryId = null;
          else {
            const c = findByName(board.categories, category, "categories");
            if (!c.ok) return fail(c.error);
            patch.categoryId = c.item.id;
          }
        }
        if (points) patch.points = points as Points;
        if (remind_minutes_before !== undefined) patch.remindMinutes = remind_minutes_before < 0 ? null : remind_minutes_before;
        if (Object.keys(patch).length === 0) return fail("Nothing to change.");
        const after = await updateTaskAs(ctx, task.id, patch);
        return ok({ updated: view(after, board, ctx) });
      } catch (error) {
        return pbError(error, "change the task");
      }
    },
  );

  server.registerTool(
    "add_comment",
    {
      title: "Comentar",
      description: "Adds a comment to a task, as the person (the task's people are notified).",
      inputSchema: { task_id: taskIdArg, text: z.string().trim().min(1).max(2000) },
      annotations: WRITE,
    },
    async ({ task_id, text }) => {
      try {
        await addCommentAs(ctx, task_id, text);
        return ok({ commented: true });
      } catch (error) {
        return pbError(error, "comment");
      }
    },
  );

  return server;
}
