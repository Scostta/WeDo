"use client";

import { createContext, use, useEffect, useMemo, useOptimistic, useState, useTransition, type ReactNode } from "react";
import { rescheduleTask } from "@/app/actions/tasks";
import { moveToDay } from "@/lib/dates";
import { useRealtimeRefresh } from "@/lib/realtime";
import type { TimelineData, TimelineTask } from "@/lib/tasks";
import { localDay, weekDays } from "@/lib/timeline";

type View = "day" | "week";

type Timeline = TimelineData & {
  monday: string;
  days: string[];
  today: string;
  now: Date;
  view: View;
  setView: (view: View) => void;
  selected: string;
  select: (day: string) => void;
  /** Tasks of each day of the week, by local day. */
  byDay: Map<string, TimelineTask[]>;
  memberName: (userId: string) => string;
  moveToDay: (task: TimelineTask, day: string) => void;
  error: string | null;
};

const TimelineContext = createContext<Timeline | null>(null);

export function useTimeline(): Timeline {
  const timeline = use(TimelineContext);
  if (!timeline) throw new Error("useTimeline must be used inside <TimelineProvider>");
  return timeline;
}

/**
 * State of the Timeline: day/week view and selected day (client-side, instant),
 * optimistic date changes from dragging, the clock for the «now» line, and Realtime.
 */
export function TimelineProvider({
  data,
  monday,
  groupId,
  nowIso,
  children,
}: {
  data: TimelineData;
  monday: string;
  groupId: string;
  nowIso: string;
  children: ReactNode;
}) {
  const [view, setView] = useState<View>("day");
  const [chosen, setChosen] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date(nowIso));
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const [tasks, applyMove] = useOptimistic(data.tasks, (state: TimelineTask[], move: { id: string; dueAt: string }) =>
    state.map((t) => (t.id === move.id ? { ...t, dueAt: move.dueAt } : t)),
  );

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(null), 4000);
    return () => clearTimeout(timer);
  }, [error]);

  const inGroup = `group_id=eq.${groupId}`;
  useRealtimeRefresh(`timeline:${groupId}`, [
    { table: "tasks", filter: inGroup },
    { table: "tasks", event: "DELETE" },
    { table: "categories", filter: inGroup },
  ]);

  const value = useMemo<Timeline>(() => {
    const days = weekDays(monday);
    const today = localDay(now.toISOString());
    // The chosen day if it's in this week; else today, if this is the current week; else Monday.
    const selected = chosen && days.includes(chosen) ? chosen : days.includes(today) ? today : monday;
    const byDay = new Map(days.map((d) => [d, [] as TimelineTask[]]));
    for (const t of tasks) byDay.get(localDay(t.dueAt))?.push(t);
    const names = new Map(data.members.map((m) => [m.userId, m.displayName]));

    return {
      ...data,
      tasks,
      monday,
      days,
      today,
      now,
      view,
      setView,
      selected,
      select: setChosen,
      byDay,
      memberName: (userId) => names.get(userId) ?? "Alguien",
      moveToDay: (task, day) => {
        if (localDay(task.dueAt) === day) return;
        startTransition(async () => {
          applyMove({ id: task.id, dueAt: moveToDay(task.dueAt, task.allDay, day) });
          const result = await rescheduleTask(task.id, day).catch(() => ({ error: "No se ha podido guardar." }));
          if (result.error) setError(result.error);
        });
      },
      error,
    };
  }, [data, tasks, monday, now, view, chosen, error, applyMove]);

  return (
    <TimelineContext value={value}>
      {children}
      <p
        role="status"
        className={`fixed inset-x-0 bottom-[calc(max(env(safe-area-inset-bottom),12px)+84px)] z-30 mx-auto w-fit max-w-[calc(100%-40px)] rounded-xl bg-ink px-4 py-3 text-sm font-medium text-white shadow-lg ${
          error ? "" : "sr-only"
        }`}
      >
        {error}
      </p>
    </TimelineContext>
  );
}
