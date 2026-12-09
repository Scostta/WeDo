import type { BoardCategory } from "@/lib/board";
import type { Member } from "@/lib/groups";
import { getTaskDetail } from "@/lib/tasks";
import { TaskDetailSheet } from "./TaskDetailSheet";

/** Loads `?tarea=<id>` (if any) and shows its detail sheet over the current tab. */
export async function TaskDetailFromParams({
  taskId,
  groupId,
  me,
  categories,
  members,
  nowIso,
  confirmPoints,
}: {
  taskId: string | undefined | string[];
  groupId: string;
  me: string;
  categories: BoardCategory[];
  members: Member[];
  nowIso: string;
  confirmPoints: boolean;
}) {
  if (typeof taskId !== "string") return null;
  const detail = await getTaskDetail(taskId, groupId);
  if (!detail) return null;
  return (
    <TaskDetailSheet
      key={detail.id}
      detail={detail}
      categories={categories}
      members={members}
      me={me}
      nowIso={nowIso}
      confirmPoints={confirmPoints}
    />
  );
}
