import { isOverdue } from "@/lib/dates";
import type { TimelineTask } from "@/lib/tasks";

const REPEAT_TEXT = { daily: "se repite cada día", weekly: "se repite cada semana", monthly: "se repite cada mes" } as const;

/** What goes after the person's name on a Timeline card («Lucía · hecha»). */
export function cardNote(task: TimelineTask, now: Date): string | null {
  if (task.doneAt) return "hecha";
  if (isOverdue(task, now)) return "vencida";
  if (task.stepsTotal > 0) return `${task.stepsDone} de ${task.stepsTotal} pasos`;
  if (task.repeatRule) return REPEAT_TEXT[task.repeatRule];
  if (task.allDay) return "todo el día";
  return null;
}
