import type { Metadata } from "next";
import { Suspense } from "react";
import { BoardControls } from "@/components/board/BoardControls";
import { BoardList } from "@/components/board/BoardList";
import { BoardProvider } from "@/components/board/BoardProvider";
import { TaskDetailFromParams } from "@/components/detail/TaskDetailFromParams";
import { Header } from "@/components/Header";
import { getUser } from "@/lib/auth";
import { DEFAULT_FILTERS } from "@/lib/board";
import { getActiveGroup } from "@/lib/groups";
import { getBoardData } from "@/lib/tasks";

export const metadata: Metadata = { title: "Tareas" };

type Props = PageProps<"/[grupo]/tareas">;

async function Board({ params: route, searchParams }: Props) {
  const [user, { active }, params] = await Promise.all([
    getUser(),
    route.then((p) => getActiveGroup(p.grupo)),
    searchParams,
  ]);
  const data = await getBoardData(active.id);
  const nowIso = new Date().toISOString();

  return (
    // Keyed by group: switching groups starts with fresh filters.
    <BoardProvider
      key={active.id}
      data={data}
      me={user.id}
      groupId={active.id}
      nowIso={nowIso}
      group={{ name: active.name, inviteCode: active.inviteCode, confirmPoints: active.confirmPoints }}
      initialFilters={{
        ...DEFAULT_FILTERS,
        person: typeof params.persona === "string" ? (params.persona === user.id ? "me" : params.persona) : "all",
        category: typeof params.categoria === "string" ? params.categoria : "all",
      }}
    >
      <Header params={route} title="Tareas">
        <BoardControls />
      </Header>
      <main>
        <BoardList />
      </main>
      <TaskDetailFromParams
        taskId={params.tarea}
        groupId={active.id}
        me={user.id}
        categories={data.categories}
        members={data.members}
        nowIso={nowIso}
        confirmPoints={active.confirmPoints}
      />
    </BoardProvider>
  );
}

function BoardSkeleton({ params }: Pick<Props, "params">) {
  return (
    <>
      <Header params={params} title="Tareas">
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

export default function TareasPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<BoardSkeleton params={params} />}>
      <Board params={params} searchParams={searchParams} />
    </Suspense>
  );
}
