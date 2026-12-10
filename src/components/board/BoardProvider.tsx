"use client";

import {
  createContext,
  use,
  useEffect,
  useMemo,
  useOptimistic,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { moveTask, setTaskDone, type ActionResult } from "@/app/actions/tasks";
import { Toast, useFlash } from "@/components/Toast";
import { DEFAULT_FILTERS, NO_CATEGORY, UNASSIGNED, type BoardTask, type Filters } from "@/lib/board";
import type { Member } from "@/lib/groups";
import { useRealtimeRefresh } from "@/lib/realtime";
import type { BoardData } from "@/lib/tasks";
import { PointsStar } from "@/components/Points";
import { completedToast } from "@/lib/points";
import { Confetti } from "@/components/Celebration";

/** How long a just-ticked task celebrates in its place (TaskCard folds it away at CELEBRATION_LEAVE_MS). */
export const CELEBRATION_MS = 1050;
export const CELEBRATION_LEAVE_MS = 700;

type Board = BoardData & {
  me: string;
  group: { name: string; inviteCode: string; confirmPoints: boolean };
  now: Date;
  filters: Filters;
  setFilters: (filters: Filters) => void;
  memberName: (userId: string) => string;
  /** Their profile photo's URL, or null (nobody, or no photo: their initial). */
  memberPhoto: (userId: string | null) => string | null;
  toggleDone: (task: BoardTask) => void;
  /** Tasks just ticked, still celebrating in their place before folding into «hechas». */
  completing: ReadonlySet<string>;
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
  initialFilters = DEFAULT_FILTERS,
  group,
  children,
}: {
  data: BoardData;
  me: string;
  /** For the welcome card of a new group. */
  group: { name: string; inviteCode: string; confirmPoints: boolean };
  groupId: string;
  /** From the URL (`?persona=`, `?categoria=`), e.g. the «Repartir tareas» insight. */
  initialFilters?: Filters;
  /** Server time of the render, so server and client agree on what's overdue. */
  nowIso: string;
  children: ReactNode;
}) {
  const [filters, setFilters] = useState<Filters>(initialFilters);
  // The tab stays mounted: a link with other `?persona=`/`?categoria=` (an insight) must apply them.
  const urlFilters = `${initialFilters.person}|${initialFilters.category}`;
  const [seenUrlFilters, setSeenUrlFilters] = useState(urlFilters);
  if (urlFilters !== seenUrlFilters) {
    setSeenUrlFilters(urlFilters);
    setFilters(initialFilters);
  }
  const [now, setNow] = useState(() => new Date(nowIso));
  const [error, setError] = useFlash();
  const [earned, setEarned] = useFlash(2500);
  const [completing, setCompleting] = useState<ReadonlySet<string>>(() => new Set());
  const [confetti, setConfetti] = useState(false);
  const [, startTransition] = useTransition();
  const [tasks, applyChange] = useOptimistic(data.tasks, (state: BoardTask[], change: Change) =>
    state.map((t) => (t.id === change.id ? { ...t, ...change.patch } : t)),
  );

  // Overdue depends on the clock.
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);


  // Realtime: any change to the group's tasks or categories refetches the list.
  const inGroup = `group = "${groupId}"`;
  useRealtimeRefresh(`board:${groupId}`, [
    { collection: "tasks", filter: inGroup },
    { collection: "categories", filter: inGroup },
  ]);

  const board = useMemo<Board>(() => {
    const names = new Map(data.members.map((m: Member) => [m.userId, m.displayName]));
    const photos = new Map(data.members.map((m) => [m.userId, m.photo]));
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
      person: ["all", "me", UNASSIGNED].includes(filters.person) || names.has(filters.person) ? filters.person : "all",
    };

    return {
      ...data,
      tasks,
      me,
      group,
      now,
      filters: effective,
      setFilters,
      memberName: (userId) => names.get(userId) ?? "Alguien",
      memberPhoto: (userId) => (userId ? (photos.get(userId) ?? null) : null),
      toggleDone: (task) => {
        const done = !task.doneAt;
        if (done) {
          // Nobody's task: it becomes mine (pb_hooks), and so do its points.
          const taker = task.assigneeId ?? me;
          const points = completedToast(task.points, taker, me, names.get(taker) ?? "Alguien", group.confirmPoints);
          // My last pending task: a bigger celebration.
          const lastOfMine = taker === me && !tasks.some((t) => !t.doneAt && t.assigneeId === me && t.id !== task.id);
          setEarned(lastOfMine ? `¡Has terminado todas tus tareas! ${points}` : points);
          if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            navigator.vibrate?.(12);
            setCompleting((s) => new Set(s).add(task.id));
            setTimeout(() => {
              setCompleting((s) => {
                const next = new Set(s);
                next.delete(task.id);
                return next;
              });
            }, CELEBRATION_MS);
            if (lastOfMine) {
              setConfetti(true);
              setTimeout(() => setConfetti(false), 2600);
            }
          }
        }
        const patch = done ? { doneAt: new Date().toISOString(), assigneeId: task.assigneeId ?? me } : { doneAt: null };
        run({ id: task.id, patch }, () =>
          setTaskDone(task.id, done),
        );
      },
      moveToSection: (task, sectionKey) => {
        const categoryId = sectionKey === NO_CATEGORY ? null : sectionKey;
        if (categoryId === task.categoryId) return;
        run({ id: task.id, patch: { categoryId } }, () => moveTask(task.id, categoryId));
      },
      completing,
    };
  }, [data, tasks, me, group, now, filters, completing, setError, setEarned, applyChange]);

  return (
    <BoardContext value={board}>
      {children}
      <Toast message={error} />
      <Toast message={earned} icon={<PointsStar size={16} />} />
      {confetti ? <Confetti /> : null}
    </BoardContext>
  );
}
