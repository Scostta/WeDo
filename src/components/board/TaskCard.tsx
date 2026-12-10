"use client";

import { forwardRef, type HTMLAttributes } from "react";
import { Check, Clock, GripVertical } from "lucide-react";
import { Avatar, UNASSIGNED_LABEL } from "@/components/Avatar";
import { CategoryPill } from "@/components/CategoryPill";
import { StretchedLink } from "@/components/StretchedLink";
import { focusRing } from "@/components/ui";
import type { BoardCategory, BoardTask } from "@/lib/board";
import { formatWhen } from "@/lib/dates";
import { PointsPill, PointsStar } from "@/components/Points";
import { Burst } from "@/components/Celebration";
import type { CategoryColor } from "@/lib/colors";

type Props = {
  task: BoardTask;
  /** null: unassigned. */
  assigneeName: string | null;
  assigneePhoto?: string | null;
  /** Shown in the «Vencidas» block, where tasks are out of their category. */
  category?: BoardCategory | null;
  late: boolean;
  now: Date;
  onToggle?: () => void;
  /** Where tapping the task opens its detail. */
  href?: string;
  dragging?: boolean;
  overlay?: boolean;
  /** Just ticked: the check pops, bits fly out and «+N» floats up (then the list folds it away). */
  celebrating?: boolean;
  /** The bits' color: the task's category. */
  burstColor?: CategoryColor | null;
  /** Show «+N» floating up (not when the group confirms points first). */
  floatPoints?: boolean;
} & HTMLAttributes<HTMLDivElement>;

/** The tick, drawn so it can be animated. */
function Tick({ animate }: { animate: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12.5l4.5 4.5L19 7.5" className={animate ? "wd-draw" : undefined} />
    </svg>
  );
}


/** One task in the list. Long press (touch) or drag (mouse) moves it. */
export const TaskCard = forwardRef<HTMLDivElement, Props>(function TaskCard(
  { task, assigneeName, assigneePhoto = null, category, late, now, onToggle, href, dragging, overlay, celebrating = false, burstColor = null, floatPoints = true, className, ...rest },
  ref,
) {
  const done = Boolean(task.doneAt) || celebrating;
  const when = task.dueAt ? formatWhen(task.dueAt, task.allDay, now) : null;

  return (
    <div
      ref={ref}
      {...rest}
      className={`relative flex items-center gap-1 rounded-[14px] border bg-surface py-0.5 pr-3 pl-1.5 select-none [-webkit-touch-callout:none] ${
        late ? "border-danger/25" : "border-border"
      } ${dragging ? "opacity-40" : ""} ${overlay ? "cursor-grabbing shadow-[0_12px_30px_rgb(28_24_54/0.18)]" : "cursor-grab"} ${className ?? ""}`}
    >
      <GripVertical aria-hidden size={16} className="shrink-0 text-ink-3" />
      <button
        type="button"
        onClick={onToggle}
        aria-label={done ? `Marcar «${task.title}» como pendiente` : `Marcar «${task.title}» como hecha`}
        className={`relative grid size-11 shrink-0 place-items-center rounded-full ${focusRing}`}
      >
        {celebrating ? <span aria-hidden className="wd-ring absolute inset-0 m-auto size-6 rounded-full border-2 border-primary" /> : null}
        <span
          className={`grid size-6 place-items-center rounded-full border-2 transition-colors duration-200 ${
            done ? "border-primary bg-primary text-white" : "border-ink-3 bg-surface"
          } ${celebrating ? "wd-pop" : ""}`}
        >
          {done ? celebrating ? <Tick animate /> : <Check aria-hidden size={14} strokeWidth={3} /> : null}
        </span>
        {celebrating ? <Burst color={burstColor} /> : null}
      </button>
      {celebrating && floatPoints ? (
        <span
          aria-hidden
          className="wd-float pointer-events-none absolute top-1 right-12 z-10 inline-flex items-center gap-1 rounded-full bg-cat-amber-bg px-2 py-0.5 text-sm font-bold text-cat-amber-fg shadow-sm"
        >
          +{task.points}
          <PointsStar size={13} />
        </span>
      ) : null}
      {/* The whole text area opens the detail (stretched link); the drag overlay has no link. */}
      <div className="relative flex min-w-0 flex-1 flex-col justify-center gap-[5px] self-stretch rounded-lg py-1.5">
        {href ? (
          <StretchedLink
            href={href}
            title={task.title}
            className={`text-[15px] leading-[1.3] font-medium line-through transition-[color,text-decoration-color] duration-500 ${
              done ? "text-ink-2 decoration-ink-2" : "text-ink decoration-transparent"
            }`}
          />
        ) : (
          <span
            className={`text-[15px] leading-[1.3] font-medium line-through ${done ? "text-ink-2 decoration-ink-2" : "text-ink decoration-transparent"}`}
          >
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
      <span role="img" aria-label={assigneeName ? `Asignada a ${assigneeName}` : UNASSIGNED_LABEL}>
        <Avatar name={assigneeName} photo={assigneePhoto} size={30} />
      </span>
    </div>
  );
});
