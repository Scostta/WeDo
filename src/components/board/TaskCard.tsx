"use client";

import Link from "next/link";
import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import { Check, Clock, GripVertical } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { CategoryPill } from "@/components/CategoryPill";
import { focusRing } from "@/components/ui";
import type { BoardCategory, BoardTask } from "@/lib/board";
import { formatWhen } from "@/lib/dates";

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

const bodyClass = "flex min-w-0 flex-1 flex-col gap-[5px] self-stretch justify-center rounded-lg py-1.5";

/** The text of the card: a link to the detail, or plain (drag overlay). */
function Body({ href, title, children }: { href?: string; title: string; children: ReactNode }) {
  if (!href) return <div className={bodyClass}>{children}</div>;
  return (
    <Link href={href} scroll={false} aria-label={`Abrir «${title}»`} className={`${bodyClass} ${focusRing}`}>
      {children}
    </Link>
  );
}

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
      <Body href={href} title={task.title}>
        <span className={`text-[15px] leading-[1.3] font-medium ${done ? "text-ink-3 line-through" : "text-ink"}`}>
          {task.title}
        </span>
        {when || category || task.stepsTotal > 0 ? (
          <span className="flex flex-wrap items-center gap-1.5 text-xs">
            {when ? (
              <span className={`flex items-center gap-1 ${late ? "font-semibold text-danger" : "text-ink-2"}`}>
                <Clock aria-hidden size={12} strokeWidth={2.25} />
                {when}
              </span>
            ) : null}
            {category ? <CategoryPill name={category.name} color={category.color} size="sm" /> : null}
            {task.stepsTotal > 0 ? (
              <span className="text-ink-2">
                · {task.stepsDone}/{task.stepsTotal} pasos
              </span>
            ) : null}
          </span>
        ) : null}
      </Body>
      <span role="img" aria-label={`Asignada a ${assigneeName}`}>
        <Avatar name={assigneeName} size={30} />
      </span>
    </div>
  );
});
