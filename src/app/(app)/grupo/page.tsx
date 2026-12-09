import type { Metadata } from "next";
import { Suspense } from "react";
import { CategoriesPanel } from "@/components/CategoriesPanel";
import { Header } from "@/components/Header";
import { MembersPanel } from "@/components/MembersPanel";
import { ShareGroup } from "@/components/ShareGroup";
import { getShareInfo } from "@/app/actions/groups";
import { SegmentedLinks } from "@/components/segmented";
import { getUser } from "@/lib/auth";
import { countByCategory } from "@/lib/board";
import { getActiveGroup, getMembers } from "@/lib/groups";
import { getBoardData } from "@/lib/tasks";

export const metadata: Metadata = { title: "Grupo" };

type View = "miembros" | "categorias";

function viewFrom(value: string | string[] | undefined): View {
  return value === "categorias" ? "categorias" : "miembros";
}

async function Tabs({ searchParams }: { searchParams: PageProps<"/grupo">["searchParams"] }) {
  const view = viewFrom((await searchParams).vista);
  return (
    <SegmentedLinks
      label="Secciones del grupo"
      selected={view}
      options={[
        { value: "miembros", label: "Miembros", href: "/grupo" },
        { value: "categorias", label: "Categorías", href: "/grupo?vista=categorias" },
      ]}
    />
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/grupo">["searchParams"] }) {
  const view = viewFrom((await searchParams).vista);
  return view === "categorias" ? <Categories /> : <Members />;
}

async function Categories() {
  const { active } = await getActiveGroup();
  const { tasks, categories } = await getBoardData(active.id);
  const { total, done } = countByCategory(tasks);
  return <CategoriesPanel categories={categories} total={total} done={done} />;
}

async function Members() {
  const [user, { active }] = await Promise.all([getUser(), getActiveGroup()]);
  const [members, share] = await Promise.all([getMembers(active.id), getShareInfo()]);

  return (
    <>
      <MembersPanel members={members} myId={user.id} />
      <ShareGroup share={share} />
    </>
  );
}

export default function GrupoPage({ searchParams }: PageProps<"/grupo">) {
  return (
    <>
      <Header title="Grupo">
        <Suspense fallback={<div className="h-[52px] flex-1 rounded-xl bg-segment" />}>
          <Tabs searchParams={searchParams} />
        </Suspense>
      </Header>
      <main className="flex flex-col gap-3 px-5 pt-1">
        <Suspense fallback={<div className="h-64 rounded-card bg-surface" />}>
          <Content searchParams={searchParams} />
        </Suspense>
      </main>
    </>
  );
}
