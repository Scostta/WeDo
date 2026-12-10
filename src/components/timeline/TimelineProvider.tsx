"use client";

import { createContext, use, useCallback, useEffect, useMemo, useOptimistic, useState, useTransition, type ReactNode } from "react";
import { Toast, useFlash } from "@/components/Toast";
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
  /** Their profile photo's URL, or null (nobody, or no photo: their initial). */
  memberPhoto: (userId: string | null) => string | null;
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
  initialView,
  children,
}: {
  data: TimelineData;
  monday: string;
  groupId: string;
  nowIso: string;
  /** From `?vista=semana`, so a reload keeps the view. */
  initialView: View;
  children: ReactNode;
}) {
  const [view, setViewState] = useState<View>(initialView);
  // The tab stays mounted: a link to `?vista=semana` (an insight) must switch the view.
  const [seenInitialView, setSeenInitialView] = useState(initialView);
  if (initialView !== seenInitialView) {
    setSeenInitialView(initialView);
    setViewState(initialView);
  }
  // Instant switch, but remembered in the URL (history API: no navigation, no server trip).
  const setView = useCallback((next: View) => {
    setViewState(next);
    const url = new URL(window.location.href);
    if (next === "week") url.searchParams.set("vista", "semana");
    else url.searchParams.delete("vista");
    window.history.replaceState(null, "", url);
  }, []);
  const [chosen, setChosen] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date(nowIso));
  const [error, setError] = useFlash();
  const [, startTransition] = useTransition();
  const [tasks, applyMove] = useOptimistic(data.tasks, (state: TimelineTask[], move: { id: string; dueAt: string }) =>
    state.map((t) => (t.id === move.id ? { ...t, dueAt: move.dueAt } : t)),
  );

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);


  const inGroup = `group = "${groupId}"`;
  useRealtimeRefresh(`timeline:${groupId}`, [
    { collection: "tasks", filter: inGroup },
    { collection: "categories", filter: inGroup },
  ]);

  const value = useMemo<Timeline>(() => {
    const days = weekDays(monday);
    const today = localDay(now.toISOString());
    // The chosen day if it's in this week; else today, if this is the current week; else Monday.
    const selected = chosen && days.includes(chosen) ? chosen : days.includes(today) ? today : monday;
    const byDay = new Map(days.map((d) => [d, [] as TimelineTask[]]));
    for (const t of tasks) byDay.get(localDay(t.dueAt))?.push(t);
    const names = new Map(data.members.map((m) => [m.userId, m.displayName]));
    const photos = new Map(data.members.map((m) => [m.userId, m.photo]));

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
      memberPhoto: (userId) => (userId ? (photos.get(userId) ?? null) : null),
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
  }, [data, tasks, monday, now, view, setView, chosen, error, setError, applyMove]);

  return (
    <TimelineContext value={value}>
      {children}
      <Toast message={error} />
    </TimelineContext>
  );
}
