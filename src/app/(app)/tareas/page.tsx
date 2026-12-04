import type { Metadata } from "next";
import { Suspense } from "react";
import { BoardControls } from "@/components/board/BoardControls";
import { BoardList } from "@/components/board/BoardList";
import { BoardProvider } from "@/components/board/BoardProvider";
import { TaskDetailSheet } from "@/components/detail/TaskDetailSheet";
import { Header } from "@/components/Header";
import { getUser } from "@/lib/auth";
import { getActiveGroup } from "@/lib/groups";
import { getBoardData, getTaskDetail } from "@/lib/tasks";

export const metadata: Metadata = { title: "Tareas" };

async function Board({ searchParams }: { searchParams: PageProps<"/tareas">["searchParams"] }) {
  const [user, { active }, params] = await Promise.all([getUser(), getActiveGroup(), searchParams]);
  const taskId = typeof params.tarea === "string" ? params.tarea : null;
  const [data, detail] = await Promise.all([
    getBoardData(active.id),
    taskId ? getTaskDetail(taskId, active.id) : null,
  ]);
  const nowIso = new Date().toISOString();

  return (
    // Keyed by group: switching groups starts with fresh filters.
    <BoardProvider key={active.id} data={data} me={user.id} groupId={active.id} nowIso={nowIso}>
      <Header title="Tareas">
        <BoardControls />
      </Header>
      <BoardList />
      {detail ? (
        <TaskDetailSheet
          key={detail.id}
          detail={detail}
          categories={data.categories}
          members={data.members}
          me={user.id}
          nowIso={nowIso}
        />
      ) : null}
    </BoardProvider>
  );
}

function BoardSkeleton() {
  return (
    <>
      <Header title="Tareas">
        <div className="h-[52px] flex-1 rounded-xl bg-segment" />
      </Header>
      <div aria-hidden className="flex flex-col gap-2 px-5 pt-1">
        <div className="h-8 w-28 rounded-full bg-segment" />
        <div className="h-16 rounded-[14px] bg-surface" />
        <div className="h-16 rounded-[14px] bg-surface" />
      </div>
    </>
  );
}

export default function TareasPage({ searchParams }: PageProps<"/tareas">) {
  return (
    <Suspense fallback={<BoardSkeleton />}>
      <Board searchParams={searchParams} />
    </Suspense>
  );
}
