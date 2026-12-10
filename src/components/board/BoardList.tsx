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
  type DragStartEvent,
} from "@dnd-kit/core";
import { useEffect, useId, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { CategoryPill } from "@/components/CategoryPill";
import { focusRing } from "@/components/ui";
import { buildSections, type BoardTask, type Section } from "@/lib/board";
import { isOverdue } from "@/lib/dates";
import { CELEBRATION_LEAVE_MS, useBoard } from "./BoardProvider";
import { TaskCard } from "./TaskCard";
import { WelcomeCard } from "./WelcomeCard";
import { groupPath } from "@/lib/group-path";
import { useGroupId } from "@/lib/use-group";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function sectionName(section: Section) {
  if (section.kind === "overdue") return "Vencidas";
  if (section.kind === "none") return "Sin categoría";
  return section.category.name;
}

function DraggableTask({ task, inOverdue }: { task: BoardTask; inOverdue: boolean }) {
  const { now, memberName, memberPhoto, categories, toggleDone, completing, group } = useBoard();
  const celebrating = completing.has(task.id);
  // Celebrating, then folding away (height and opacity) before it moves to «hechas»
  // (where it's a new card: this one is never reused, so `folded` never needs resetting).
  const [folded, setFolded] = useState(false);
  useEffect(() => {
    if (!celebrating) return;
    const timer = setTimeout(() => setFolded(true), CELEBRATION_LEAVE_MS);
    return () => clearTimeout(timer);
  }, [celebrating]);
  const leaving = celebrating && folded;
  const groupId = useGroupId();
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: task.id, data: { task } });
  const category = inOverdue ? (categories.find((c) => c.id === task.categoryId) ?? null) : null;
  return (
    <li
      className={`grid transition-[grid-template-rows,opacity,margin,translate] duration-300 ease-in ${
        leaving ? "-mb-2 grid-rows-[0fr] translate-x-6 opacity-0" : "grid-rows-[1fr]"
      }`}
    >
      <div className={`min-h-0 ${leaving ? "overflow-hidden" : ""}`}>
      <TaskCard
        ref={setNodeRef}
        {...listeners}
        task={task}
        assigneeName={task.assigneeId ? memberName(task.assigneeId) : null}
        assigneePhoto={memberPhoto(task.assigneeId)}
        category={category}
        late={isOverdue(task, now)}
        now={now}
        onToggle={() => toggleDone(task)}
        href={groupPath(groupId, `/tareas?tarea=${task.id}`)}
        dragging={isDragging}
        celebrating={celebrating}
        burstColor={categories.find((c) => c.id === task.categoryId)?.color ?? null}
        floatPoints={!group.confirmPoints}
      />
      </div>
    </li>
  );
}

function TaskSection({ section, dragging, forceDoneOpen }: { section: Section; dragging: boolean; forceDoneOpen: boolean }) {
  const headingId = useId();
  const [doneOpen, setDoneOpen] = useState(false);
  const overdue = section.kind === "overdue";
  const { setNodeRef, isOver } = useDroppable({ id: section.key, disabled: overdue });
  const empty = section.pending.length === 0 && section.done.length === 0;
  const showDone = forceDoneOpen || doneOpen;

  return (
    <section
      ref={setNodeRef}
      aria-labelledby={headingId}
      className={`-m-1 flex flex-col gap-2 rounded-2xl p-1 ${isOver ? "bg-primary-tint" : ""}`}
    >
      <div className="flex items-center justify-between">
        <h2 id={headingId}>
          {overdue ? (
            <span className="inline-flex items-center gap-2 rounded-full bg-danger-bg px-3 py-1.5 text-[15px] font-semibold text-danger">
              <span aria-hidden className="size-2 rounded-full bg-danger" />
              Vencidas
            </span>
          ) : (
            <CategoryPill name={sectionName(section)} color={section.kind === "category" ? section.category.color : null} />
          )}
        </h2>
        <span className={`text-xs ${overdue ? "font-semibold text-danger" : "text-ink-2"}`}>
          {overdue ? "Revisar" : plural(section.pending.length, "pendiente", "pendientes")}
        </span>
      </div>

      {section.pending.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {section.pending.map((t) => (
            <DraggableTask key={t.id} task={t} inOverdue={overdue} />
          ))}
        </ul>
      ) : null}

      {section.done.length > 0 ? (
        <>
          <button
            type="button"
            aria-expanded={showDone}
            onClick={() => setDoneOpen(!doneOpen)}
            disabled={forceDoneOpen}
            className={`-my-1 flex min-h-11 items-center gap-1 self-start rounded-lg px-1 text-[13px] font-semibold text-ink-2 ${focusRing}`}
          >
            {plural(section.done.length, "hecha", "hechas")}
            <ChevronDown aria-hidden size={16} className={showDone ? "rotate-180" : ""} />
          </button>
          {showDone ? (
            <ul aria-label={`Hechas en ${sectionName(section)}`} className="flex flex-col gap-2">
              {section.done.map((t) => (
                <DraggableTask key={t.id} task={t} inOverdue={false} />
              ))}
            </ul>
          ) : null}
        </>
      ) : null}

      {empty && dragging ? (
        <div className="grid h-11 place-items-center rounded-xl border-[1.5px] border-dashed border-border text-xs text-ink-2">
          Suelta aquí una tarea
        </div>
      ) : null}
    </section>
  );
}

/** The task list grouped by category, with drag & drop between categories. */
export function BoardList() {
  const { tasks, categories, members, group, filters, me, now, memberName, memberPhoto, moveToSection, completing } = useBoard();
  const [active, setActive] = useState<BoardTask | null>(null);
  // A task that's celebrating stays in its place (as pending) until it folds away.
  const shown = useMemo(
    () => (completing.size ? tasks.map((t) => (completing.has(t.id) ? { ...t, doneAt: null } : t)) : tasks),
    [tasks, completing],
  );
  const sections = useMemo(
    () => buildSections(shown, categories, filters, me, now),
    [shown, categories, filters, me, now],
  );
  const names = useMemo(() => new Map(sections.map((s) => [s.key, sectionName(s)])), [sections]);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // Long press on touch screens, so the list still scrolls normally.
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
  );

  const announcements: Announcements = {
    onDragStart: ({ active }) => `Has cogido «${(active.data.current?.task as BoardTask).title}».`,
    onDragOver: ({ over }) => (over ? `Encima de ${names.get(String(over.id))}.` : "Fuera de las categorías."),
    onDragEnd: ({ over }) => (over ? `Movida a ${names.get(String(over.id))}.` : "Soltada sin cambios."),
    onDragCancel: () => "Cancelado.",
  };

  function onDragStart(e: DragStartEvent) {
    setActive((e.active.data.current?.task as BoardTask) ?? null);
  }

  function onDragEnd(e: DragEndEvent) {
    const task = e.active.data.current?.task as BoardTask | undefined;
    setActive(null);
    if (!task || !e.over || e.over.id === "overdue") return;
    moveToSection(task, String(e.over.id));
  }

  const dragging = active !== null;
  const visible = sections.filter((s) => dragging || s.pending.length > 0 || s.done.length > 0);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActive(null)}
      accessibility={{ announcements, screenReaderInstructions: { draggable: "Mantén pulsada la tarea para moverla a otra categoría." } }}
    >
      <div className="flex flex-col gap-[18px] px-5 pt-1 pb-6">
        {visible.map((s) => (
          <TaskSection key={s.key} section={s} dragging={dragging} forceDoneOpen={filters.status === "done"} />
        ))}
        {tasks.length === 0 ? (
          <WelcomeCard
            groupName={group.name}
            inviteCode={group.inviteCode}
            hasMembers={members.filter((m) => m.joined).length > 1}
            hasCategories={categories.length > 0}
          />
        ) : visible.length === 0 ? (
          <p className="my-6 text-center text-sm text-ink-2">Nada pendiente con estos filtros.</p>
        ) : null}
      </div>
      <DragOverlay dropAnimation={null}>
        {active ? (
          <TaskCard
            task={active}
            assigneeName={active.assigneeId ? memberName(active.assigneeId) : null}
            assigneePhoto={memberPhoto(active.assigneeId)}
            late={isOverdue(active, now)}
            now={now}
            overlay
          />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

