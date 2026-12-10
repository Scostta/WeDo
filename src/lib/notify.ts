import type { AppNotification, NotificationType } from "@/lib/notifications";

/**
 * Who is told what when a task changes or gets a comment (what the old
 * database triggers did). Pure: the actions load the data, these decide, and
 * the service account writes the notifications.
 */

export type TaskSnapshot = {
  id: string;
  group: string;
  title: string;
  /** null: unassigned. */
  assignee: string | null;
  createdBy: string | null;
  dueAt: string | null;
  allDay: boolean;
  doneAt: string | null;
  /** Set on the next occurrence of a repeating task: not a «new» task for anyone. */
  repeatOf: string | null;
};

export type Draft = {
  user: string;
  group: string;
  type: NotificationType;
  task: string;
  payload: AppNotification["payload"];
};

export type Actor = { id: string; name: string | null };

function base(task: TaskSnapshot, actor: Actor): AppNotification["payload"] {
  return { actor_id: actor.id, actor_name: actor.name, title: task.title, due_at: task.dueAt, all_day: task.allDay };
}

/**
 * `before` is null when the task was just created.
 * - assigned: the (new) assignee, unless they did it themselves;
 * - done: whoever created it, the assignee and people who commented, except who completed it.
 * Only current members of the group are told.
 */
export function taskChangeDrafts(input: {
  before: TaskSnapshot | null;
  after: TaskSnapshot;
  actor: Actor;
  members: Set<string>;
  commenters?: string[];
}): Draft[] {
  const { before, after, actor, members } = input;
  const drafts: Draft[] = [];
  const to = (user: string | null) => user !== null && user !== actor.id && members.has(user);

  const newlyAssigned = before === null ? after.repeatOf === null : before.assignee !== after.assignee;
  if (newlyAssigned && after.assignee && to(after.assignee)) {
    drafts.push({ user: after.assignee, group: after.group, type: "assigned", task: after.id, payload: base(after, actor) });
  }

  if (before !== null && before.doneAt === null && after.doneAt !== null) {
    const people = new Set([after.createdBy, after.assignee, ...(input.commenters ?? [])]);
    for (const user of people) {
      if (user && to(user)) {
        drafts.push({ user, group: after.group, type: "done", task: after.id, payload: base(after, actor) });
      }
    }
  }
  return drafts;
}

/** A comment: the assignee and whoever created the task, except the author. */
export function commentDrafts(input: { task: TaskSnapshot; actor: Actor; body: string; members: Set<string> }): Draft[] {
  const { task, actor, members } = input;
  const people = new Set([task.assignee, task.createdBy]);
  return [...people]
    .filter((user): user is string => user !== null && user !== actor.id && members.has(user))
    .map((user) => ({
      user,
      group: task.group,
      type: "comment" as const,
      task: task.id,
      payload: { actor_id: actor.id, actor_name: actor.name, title: task.title, comment: input.body.slice(0, 140) },
    }));
}
