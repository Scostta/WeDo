"use client";

import { forwardRef, type HTMLAttributes } from "react";
import { Check, Clock, GripVertical } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { CategoryPill } from "@/components/CategoryPill";
import { StretchedLink } from "@/components/StretchedLink";
import { focusRing } from "@/components/ui";
import type { BoardCategory, BoardTask } from "@/lib/board";
import { formatWhen } from "@/lib/dates";
import { PointsPill } from "@/components/Points";

type Props = {
  task: BoardTask;
  assigneeName: string;
  /** Shown in the «Vencidas» block, where tasks are out of their category. */
  category?: BoardCategory | null;
  late: boolean;
  now: Date;
  onToggle?: () => void;
  /** Where tapping the task opens its detail. */
  href?: string;
  dragging?: boolean;
  overlay?: boolean;
} & HTMLAttributes<HTMLDivElement>;


/** One task in the list. Long press (touch) or drag (mouse) moves it. */
export const TaskCard = forwardRef<HTMLDivElement, Props>(function TaskCard(
  { task, assigneeName, category, late, now, onToggle, href, dragging, overlay, className, ...rest },
  ref,
) {
  const done = Boolean(task.doneAt);
  const when = task.dueAt ? formatWhen(task.dueAt, task.allDay, now) : null;

  return (
    <div
      ref={ref}
      {...rest}
      className={`flex items-center gap-1 rounded-[14px] border bg-surface py-0.5 pr-3 pl-1.5 select-none [-webkit-touch-callout:none] ${
        late ? "border-danger/25" : "border-border"
      } ${dragging ? "opacity-40" : ""} ${overlay ? "cursor-grabbing shadow-[0_12px_30px_rgb(28_24_54/0.18)]" : "cursor-grab"} ${className ?? ""}`}
    >
      <GripVertical aria-hidden size={16} className="shrink-0 text-ink-3" />
      <button
        type="button"
        onClick={onToggle}
        aria-label={done ? `Marcar «${task.title}» como pendiente` : `Marcar «${task.title}» como hecha`}
        className={`grid size-11 shrink-0 place-items-center rounded-full ${focusRing}`}
      >
        <span
          className={`grid size-6 place-items-center rounded-full border-2 ${
            done ? "border-primary bg-primary text-white" : "border-ink-3 bg-surface"
          }`}
        >
          {done ? <Check aria-hidden size={14} strokeWidth={3} /> : null}
        </span>
      </button>
      {/* The whole text area opens the detail (stretched link); the drag overlay has no link. */}
      <div className="relative flex min-w-0 flex-1 flex-col justify-center gap-[5px] self-stretch rounded-lg py-1.5">
        {href ? (
          <StretchedLink
            href={href}
            title={task.title}
            className={`text-[15px] leading-[1.3] font-medium ${done ? "text-ink-2 line-through" : "text-ink"}`}
          />
        ) : (
          <span className={`text-[15px] leading-[1.3] font-medium ${done ? "text-ink-2 line-through" : "text-ink"}`}>
            {task.title}
          </span>
        )}
        {/* Every task has points, so the line is always there. */}
        {
          <span className="flex flex-wrap items-center gap-1.5 text-xs">
            {when ? (
              <span className={`flex items-center gap-1 ${late ? "font-semibold text-danger" : "text-ink-2"}`}>
                <Clock aria-hidden size={12} strokeWidth={2.25} />
                {when}
              </span>
            ) : null}
            {category ? <CategoryPill name={category.name} color={category.color} size="sm" /> : null}
            <PointsPill points={task.points} />
            {task.stepsTotal > 0 ? (
              <span className="text-ink-2">
                · {task.stepsDone}/{task.stepsTotal} pasos
              </span>
            ) : null}
          </span>
        }
      </div>
      <span role="img" aria-label={`Asignada a ${assigneeName}`}>
        <Avatar name={assigneeName} size={30} />
      </span>
    </div>
  );
});
