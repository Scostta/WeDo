"use client";

import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from "@dnd-kit/core";
import Link from "next/link";
import { forwardRef, useState, type HTMLAttributes } from "react";
import { formatInTimeZone } from "date-fns-tz";
import { Info } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { focusRing } from "@/components/ui";
import { CATEGORY_DOT } from "@/lib/colors";
import { isOverdue, TIME_ZONE } from "@/lib/dates";
import type { TimelineTask } from "@/lib/tasks";
import { dayItems, dayLabel } from "@/lib/timeline";
import { useDetailHref } from "./DayView";
import { useTimeline } from "./TimelineProvider";

type RowProps = { task: TimelineTask; href?: string; dragging?: boolean; overlay?: boolean } & HTMLAttributes<HTMLElement>;

const Row = forwardRef<HTMLAnchorElement, RowProps>(function Row({ task, href, dragging, overlay, className, ...rest }, ref) {
  const { categories, memberName, now } = useTimeline();
  const late = isOverdue(task, now);
  const category = categories.find((c) => c.id === task.categoryId);
  const classes = `flex min-h-11 items-center gap-2.5 rounded-xl border bg-surface px-2.5 select-none [-webkit-touch-callout:none] ${
    late ? "border-danger/25" : "border-border"
  } ${dragging ? "opacity-40" : ""} ${overlay ? "cursor-grabbing shadow-[0_12px_30px_rgb(28_24_54/0.18)]" : "cursor-grab"} ${focusRing} ${className ?? ""}`;
  const body = (
    <>
      <span className="w-10 shrink-0 text-xs font-semibold text-ink-2">
        {task.allDay ? "Día" : formatInTimeZone(new Date(task.dueAt), TIME_ZONE, "HH:mm")}
      </span>
      <span aria-hidden className={`size-2 shrink-0 rounded-full ${late ? "bg-danger" : category ? CATEGORY_DOT[category.color] : "bg-ink-3"}`} />
      <span className={`min-w-0 flex-1 truncate text-sm font-medium ${task.doneAt ? "text-ink-3 line-through" : "text-ink"}`}>
        {task.title}
      </span>
      <Avatar name={memberName(task.assigneeId)} size={24} />
    </>
  );
  if (!href) return <div className={classes}>{body}</div>;
  return (
    <Link ref={ref} href={href} scroll={false} aria-label={`Abrir «${task.title}»`} className={classes} {...rest}>
      {body}
    </Link>
  );
});

function DraggableRow({ task }: { task: TimelineTask }) {
  const href = useDetailHref();
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: task.id, data: { task } });
  return (
    <li>
      <Row ref={setNodeRef} {...listeners} task={task} href={href(task.id)} dragging={isDragging} />
    </li>
  );
}

function DaySection({ day }: { day: string }) {
  const { byDay, today } = useTimeline();
  const { setNodeRef, isOver } = useDroppable({ id: day });
  const tasks = dayItems(byDay.get(day) ?? [], null).flatMap((it) => (it.kind === "task" ? [it.task] : []));
  const label = dayLabel(day, today);
  return (
    <section ref={setNodeRef} aria-label={label} className={`-m-1.5 flex flex-col gap-1.5 rounded-[14px] p-1.5 ${isOver ? "bg-primary-tint" : ""}`}>
      <h2 className={`text-[15px] font-semibold ${day === today ? "text-primary" : "text-ink"}`}>{label}</h2>
      {tasks.length ? (
        <ul className="flex flex-col gap-1.5">
          {tasks.map((t) => (
            <DraggableRow key={t.id} task={t} />
          ))}
        </ul>
      ) : (
        <div className="grid h-10 place-items-center rounded-[10px] border-[1.5px] border-dashed border-border text-xs text-ink-2">
          Sin tareas
        </div>
      )}
    </section>
  );
}

/** «Semana»: one section per day; dragging a task to another day changes its date. */
export function WeekView() {
  const { days, today, moveToDay } = useTimeline();
  const [active, setActive] = useState<TimelineTask | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
  );
  const name = (id: unknown) => dayLabel(String(id), today);
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Has cogido «${(active.data.current?.task as TimelineTask).title}».`,
    onDragOver: ({ over }) => (over ? `Encima de ${name(over.id)}.` : "Fuera de los días."),
    onDragEnd: ({ over }) => (over ? `Movida al ${name(over.id)}.` : "Soltada sin cambios."),
    onDragCancel: () => "Cancelado.",
  };

  function onDragEnd(e: DragEndEvent) {
    const task = e.active.data.current?.task as TimelineTask | undefined;
    setActive(null);
    if (task && e.over) moveToDay(task, String(e.over.id));
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={(e) => setActive((e.active.data.current?.task as TimelineTask) ?? null)}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActive(null)}
      accessibility={{ announcements, screenReaderInstructions: { draggable: "Mantén pulsada la tarea para moverla a otro día." } }}
    >
      <div className="flex flex-col gap-3.5 px-5 pt-1 pb-6">
        <p className="flex items-center gap-1.5 text-xs text-ink-2">
          <Info aria-hidden size={14} />
          Arrastra una tarea a otro día para cambiarla de fecha
        </p>
        {days.map((day) => (
          <DaySection key={day} day={day} />
        ))}
      </div>
      <DragOverlay dropAnimation={null}>{active ? <Row task={active} overlay /> : null}</DragOverlay>
    </DndContext>
  );
}
