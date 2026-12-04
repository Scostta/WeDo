import type { Metadata } from "next";
import { Suspense } from "react";
import { Avatar } from "@/components/Avatar";
import { CategoriesPanel } from "@/components/CategoriesPanel";
import { Header } from "@/components/Header";
import { InviteCard } from "@/components/InviteCard";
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
  const members = await getMembers(active.id);

  return (
    <>
      <ul aria-label="Miembros" className="rounded-card border border-border bg-surface">
        {members.map((m) => (
          <li key={m.userId} className="flex items-center gap-3 border-divider px-3.5 py-3 not-first:border-t">
            <Avatar name={m.displayName} />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-[15px] font-medium">
                {m.displayName}
                {m.userId === user.id ? " (tú)" : ""}
              </span>
              <span className="text-xs text-ink-2">{m.role === "admin" ? "Admin" : "Miembro"}</span>
            </div>
            <div className="flex flex-col items-end gap-0.5">
              <span className="text-[15px] font-semibold">{m.pendingCount}</span>
              <span className="text-[11px] text-ink-2">
                {m.pendingCount === 1 ? "pendiente" : "pendientes"}
              </span>
            </div>
          </li>
        ))}
      </ul>
      <InviteCard groupName={active.name} code={active.inviteCode} />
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
