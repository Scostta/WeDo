"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  use,
  useEffect,
  useMemo,
  useOptimistic,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { moveTask, setTaskDone, type ActionResult } from "@/app/actions/tasks";
import { DEFAULT_FILTERS, NO_CATEGORY, type BoardTask, type Filters } from "@/lib/board";
import type { Member } from "@/lib/groups";
import { createClient } from "@/lib/supabase/client";
import type { BoardData } from "@/lib/tasks";

type Board = BoardData & {
  me: string;
  now: Date;
  filters: Filters;
  setFilters: (filters: Filters) => void;
  memberName: (userId: string) => string;
  toggleDone: (task: BoardTask) => void;
  moveToSection: (task: BoardTask, sectionKey: string) => void;
};

const BoardContext = createContext<Board | null>(null);

export function useBoard(): Board {
  const board = use(BoardContext);
  if (!board) throw new Error("useBoard must be used inside <BoardProvider>");
  return board;
}

type Change = { id: string; patch: Partial<BoardTask> };

/**
 * State of the task list: filters, optimistic updates over the server data,
 * and Realtime (any change in the group refetches the server data).
 */
export function BoardProvider({
  data,
  me,
  groupId,
  nowIso,
  children,
}: {
  data: BoardData;
  me: string;
  groupId: string;
  /** Server time of the render, so server and client agree on what's overdue. */
  nowIso: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [now, setNow] = useState(() => new Date(nowIso));
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const [tasks, applyChange] = useOptimistic(data.tasks, (state: BoardTask[], change: Change) =>
    state.map((t) => (t.id === change.id ? { ...t, ...change.patch } : t)),
  );

  // Overdue depends on the clock.
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(null), 4000);
    return () => clearTimeout(timer);
  }, [error]);

  // Realtime: refetch when tasks or categories of the group change. When the
  // tab comes back (kept alive by the router), refetch once as well.
  const subscribedBefore = useRef(false);
  useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 300);
    };
    const inGroup = `group_id=eq.${groupId}`;
    let channel: ReturnType<typeof supabase.channel> | undefined;
    let cancelled = false;

    // Join with the user's token, not the anon key: RLS decides which changes we get.
    void (async () => {
      const { data } = await supabase.auth.getSession();
      if (cancelled || !data.session) return;
      await supabase.realtime.setAuth(data.session.access_token);
      if (cancelled) return;
      channel = supabase
        .channel(`board:${groupId}`)
        .on("postgres_changes", { event: "*", schema: "tareas", table: "tasks", filter: inGroup }, refresh)
        .on("postgres_changes", { event: "*", schema: "tareas", table: "categories", filter: inGroup }, refresh)
        // Deletes can't be filtered by column; they only carry the id.
        .on("postgres_changes", { event: "DELETE", schema: "tareas", table: "tasks" }, refresh)
        .on("postgres_changes", { event: "DELETE", schema: "tareas", table: "categories" }, refresh)
        .subscribe();
    })();

    if (subscribedBefore.current) refresh();
    subscribedBefore.current = true;
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [groupId, router]);

  const board = useMemo<Board>(() => {
    const names = new Map(data.members.map((m: Member) => [m.userId, m.displayName]));
    const categoryIds = new Set(data.categories.map((c) => c.id));

    function run(change: Change, action: () => Promise<ActionResult>) {
      startTransition(async () => {
        applyChange(change);
        const result = await action().catch(() => ({ error: "No se ha podido guardar. Vuelve a probar." }));
        if (result.error) setError(result.error);
      });
    }

    // Forget filters that point to a category or person that no longer exists.
    const effective: Filters = {
      ...filters,
      category: categoryIds.has(filters.category) ? filters.category : "all",
      person: filters.person === "all" || filters.person === "me" || names.has(filters.person) ? filters.person : "all",
    };

    return {
      ...data,
      tasks,
      me,
      now,
      filters: effective,
      setFilters,
      memberName: (userId) => names.get(userId) ?? "Alguien",
      toggleDone: (task) => {
        const done = !task.doneAt;
        run({ id: task.id, patch: { doneAt: done ? new Date().toISOString() : null } }, () =>
          setTaskDone(task.id, done),
        );
      },
      moveToSection: (task, sectionKey) => {
        const categoryId = sectionKey === NO_CATEGORY ? null : sectionKey;
        if (categoryId === task.categoryId) return;
        run({ id: task.id, patch: { categoryId } }, () => moveTask(task.id, categoryId));
      },
    };
  }, [data, tasks, me, now, filters, applyChange]);

  return (
    <BoardContext value={board}>
      {children}
      <p
        role="status"
        className={`fixed inset-x-0 bottom-[calc(max(env(safe-area-inset-bottom),12px)+84px)] z-30 mx-auto w-fit max-w-[calc(100%-40px)] rounded-xl bg-ink px-4 py-3 text-sm font-medium text-white shadow-lg ${
          error ? "" : "sr-only"
        }`}
      >
        {error}
      </p>
    </BoardContext>
  );
}
