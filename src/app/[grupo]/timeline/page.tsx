import type { Metadata } from "next";
import { Suspense } from "react";
import { TaskDetailFromParams } from "@/components/detail/TaskDetailFromParams";
import { Header } from "@/components/Header";
import { TimelineBody } from "@/components/timeline/TimelineBody";
import { TimelineControls } from "@/components/timeline/TimelineControls";
import { TimelineProvider } from "@/components/timeline/TimelineProvider";
import { getUser } from "@/lib/auth";
import { localDate } from "@/lib/dates";
import { getActiveGroup } from "@/lib/groups";
import { getTimelineData } from "@/lib/tasks";
import { isDay, weekStart } from "@/lib/timeline";

export const metadata: Metadata = { title: "Timeline" };

type Props = PageProps<"/[grupo]/timeline">;

async function Timeline({ params: route, searchParams }: Props) {
  const [user, { active }, params] = await Promise.all([
    getUser(),
    route.then((p) => getActiveGroup(p.grupo)),
    searchParams,
  ]);
  const now = new Date();
  const monday = weekStart(isDay(params.semana) ? params.semana : localDate(now));
  const data = await getTimelineData(active.id, monday);
  const nowIso = now.toISOString();

  return (
    <TimelineProvider
      key={active.id}
      data={data}
      monday={monday}
      groupId={active.id}
      nowIso={nowIso}
      initialView={params.vista === "semana" ? "week" : "day"}
    >
      <Header params={route} title="Timeline">
        <TimelineControls />
      </Header>
      <main>
        <TimelineBody />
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
    </TimelineProvider>
  );
}

export default function TimelinePage({ params, searchParams }: Props) {
  return (
    <Suspense
      fallback={
        <Header params={params} title="Timeline">
          <div className="h-[52px] flex-1 rounded-xl bg-segment" />
        </Header>
      }
    >
      <Timeline params={params} searchParams={searchParams} />
    </Suspense>
  );
}
