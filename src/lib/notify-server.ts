import type PocketBase from "pocketbase";
import { fromPbDate } from "@/lib/pb/convert";
import { createServiceClient } from "@/lib/pb/server";
import type { CommentRecord, MemberRecord, TaskRecord } from "@/lib/pb/types";
import type { Draft, TaskSnapshot } from "./notify";

export function snapshot(t: TaskRecord): TaskSnapshot {
  return {
    id: t.id,
    group: t.group,
    title: t.title,
    assignee: t.assignee || null,
    createdBy: t.created_by || null,
    dueAt: fromPbDate(t.due_at),
    allDay: t.all_day,
    doneAt: fromPbDate(t.done_at),
    repeatOf: t.repeat_of || null,
  };
}

/** The group's members (user ids) and the actor's display name, read as the actor. */
export async function groupContext(pb: PocketBase, groupId: string, actorId: string) {
  const list = await pb.collection("group_members").getFullList<Pick<MemberRecord, "user" | "display_name">>({
    filter: pb.filter("group = {:groupId}", { groupId }),
    fields: "user,display_name",
  });
  return {
    members: new Set(list.map((m) => m.user)),
    actorName: list.find((m) => m.user === actorId)?.display_name ?? null,
  };
}

export async function commenters(pb: PocketBase, taskId: string): Promise<string[]> {
  const list = await pb.collection("task_comments").getFullList<Pick<CommentRecord, "user">>({
    filter: pb.filter("task = {:taskId}", { taskId }),
    fields: "user",
  });
  return list.map((c) => c.user);
}

/**
 * Writes notifications with the service account (people can't create them).
 * Never fails the action that caused them: a lost notification is logged.
 */
export async function saveDrafts(drafts: Draft[]): Promise<void> {
  if (drafts.length === 0) return;
  const service = createServiceClient();
  await Promise.all(
    drafts.map((d) =>
      service
        .collection("notifications")
        .create({ user: d.user, group: d.group, type: d.type, task: d.task, payload: d.payload })
        .catch((error: unknown) => console.error("notification not saved", d.type, error)),
    ),
  );
}
