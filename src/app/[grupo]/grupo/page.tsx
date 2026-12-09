import type { Metadata } from "next";
import { Suspense } from "react";
import { getShareInfo } from "@/app/actions/groups";
import { CategoriesPanel } from "@/components/CategoriesPanel";
import { GroupSettingsButton } from "@/components/GroupSettings";
import { Header } from "@/components/Header";
import { MembersPanel } from "@/components/MembersPanel";
import { RewardsPanel } from "@/components/rewards/RewardsPanel";
import { SegmentedLinks } from "@/components/segmented";
import { ShareGroup } from "@/components/ShareGroup";
import { getUser } from "@/lib/auth";
import { countByCategory } from "@/lib/board";
import { groupPath } from "@/lib/group-path";
import { getActiveGroup, getMembers } from "@/lib/groups";
import { getRewardsData } from "@/lib/rewards-server";
import { getBoardData } from "@/lib/tasks";

export const metadata: Metadata = { title: "Grupo" };

type Props = PageProps<"/[grupo]/grupo">;
type View = "premios" | "miembros" | "categorias";

/** Premios unless the URL says otherwise. */
function viewFrom(value: string | string[] | undefined): View {
  return value === "categorias" || value === "miembros" ? value : "premios";
}

async function Tabs({ params, searchParams }: Props) {
  const [{ grupo }, search] = await Promise.all([params, searchParams]);
  const view = viewFrom(search.vista);
  return (
    <SegmentedLinks
      label="Secciones del grupo"
      selected={view}
      options={[
        { value: "miembros", label: "Miembros", href: groupPath(grupo, "/grupo?vista=miembros") },
        { value: "categorias", label: "Categorías", href: groupPath(grupo, "/grupo?vista=categorias") },
        { value: "premios", label: "Premios", href: groupPath(grupo, "/grupo") },
      ]}
    />
  );
}

async function Settings({ params }: Pick<Props, "params">) {
  const { active } = await getActiveGroup((await params).grupo);
  return <GroupSettingsButton group={{ id: active.id, name: active.name, icon: active.icon, role: active.role }} />;
}

async function Content({ params, searchParams }: Props) {
  const [{ grupo }, search] = await Promise.all([params, searchParams]);
  const view = viewFrom(search.vista);
  if (view === "categorias") return <Categories groupId={grupo} />;
  if (view === "miembros") return <Members groupId={grupo} />;
  return <Rewards groupId={grupo} />;
}

async function Categories({ groupId }: { groupId: string }) {
  const { active } = await getActiveGroup(groupId);
  const { tasks, categories } = await getBoardData(active.id);
  const { total, done } = countByCategory(tasks);
  return <CategoriesPanel categories={categories} total={total} done={done} />;
}

async function Rewards({ groupId }: { groupId: string }) {
  const [data, members] = await Promise.all([getRewardsData(groupId), getMembers(groupId)]);
  return <RewardsPanel data={data} members={members} groupId={groupId} />;
}

async function Members({ groupId }: { groupId: string }) {
  const [user, { active }] = await Promise.all([getUser(), getActiveGroup(groupId)]);
  const [members, share] = await Promise.all([getMembers(active.id), getShareInfo(active.id)]);

  return (
    <>
      <MembersPanel members={members} myId={user.id} />
      <ShareGroup share={share} />
    </>
  );
}

export default function GrupoPage({ params, searchParams }: Props) {
  return (
    <>
      <Header params={params} title="Grupo">
        <Suspense fallback={<div className="h-[52px] flex-1 rounded-xl bg-segment" />}>
          <Tabs params={params} searchParams={searchParams} />
        </Suspense>
        <Suspense fallback={<div className="size-[52px] shrink-0 rounded-xl bg-segment" />}>
          <Settings params={params} />
        </Suspense>
      </Header>
      <main className="flex flex-col gap-3 px-5 pt-1">
        <Suspense fallback={<div className="h-64 rounded-card bg-surface" />}>
          <Content params={params} searchParams={searchParams} />
        </Suspense>
      </main>
    </>
  );
}
