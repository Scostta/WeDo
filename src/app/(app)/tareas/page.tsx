import type { Metadata } from "next";
import { Suspense } from "react";
import { BoardControls } from "@/components/board/BoardControls";
import { BoardList } from "@/components/board/BoardList";
import { BoardProvider } from "@/components/board/BoardProvider";
import { Header } from "@/components/Header";
import { getUser } from "@/lib/auth";
import { getActiveGroup } from "@/lib/groups";
import { getBoardData } from "@/lib/tasks";

export const metadata: Metadata = { title: "Tareas" };

async function Board() {
  const [user, { active }] = await Promise.all([getUser(), getActiveGroup()]);
  const data = await getBoardData(active.id);
  return (
    // Keyed by group: switching groups starts with fresh filters.
    <BoardProvider key={active.id} data={data} me={user.id} groupId={active.id} nowIso={new Date().toISOString()}>
      <Header title="Tareas">
        <BoardControls />
      </Header>
      <BoardList />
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

export default function TareasPage() {
  return (
    <Suspense fallback={<BoardSkeleton />}>
      <Board />
    </Suspense>
  );
}
