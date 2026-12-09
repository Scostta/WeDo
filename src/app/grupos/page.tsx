import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight, Plus, Settings } from "lucide-react";
import { focusRing, primaryButtonClass } from "@/components/ui";
import { CATEGORY_CHIP, groupColor } from "@/lib/colors";
import { getMyGroups, type MyGroup } from "@/lib/groups";

export const metadata: Metadata = { title: "Tus grupos" };

function meta(g: MyGroup) {
  const members = `${g.memberCount} ${g.memberCount === 1 ? "persona" : "personas"}`;
  const pending = `${g.pendingCount} ${g.pendingCount === 1 ? "pendiente" : "pendientes"}`;
  return `${members} · ${pending}`;
}

async function Groups() {
  const groups = await getMyGroups();

  if (groups.length === 0) {
    return (
      <div className="flex flex-col gap-3 rounded-card border border-border bg-surface p-5 text-center">
        <h2 className="text-lg font-bold text-title">Crea tu primer grupo</h2>
        <p className="text-sm text-ink-2">
          Para tu casa, tu familia o un viaje. ¿Te han invitado? Abre el enlace que te pasaron.
        </p>
      </div>
    );
  }

  return (
    <>
      <ul aria-label="Tus grupos" className="flex flex-col gap-3">
        {groups.map((g) => (
          <li key={g.id}>
            {/* /ir switches the active group and opens its tasks. A plain <a>: a route handler, not a page to prefetch. */}
            <a
              href={`/ir?grupo=${g.id}`}
              className={`flex min-h-20 items-center gap-3.5 rounded-card border border-border bg-surface p-3.5 hover:bg-primary-tint-soft ${focusRing}`}
            >
              <span
                aria-hidden
                className={`grid size-12 shrink-0 place-items-center rounded-2xl text-xl font-bold ${CATEGORY_CHIP[groupColor(g.id)]}`}
              >
                {g.name.charAt(0).toUpperCase()}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-[17px] font-semibold text-ink">{g.name}</span>
                <span className="text-[13px] text-ink-2">{meta(g)}</span>
                <span className="truncate text-xs text-ink-2">Tú: {g.displayName}</span>
              </span>
              <ChevronRight aria-hidden size={20} className="text-ink-2" />
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}

async function SettingsLink() {
  const groups = await getMyGroups();
  // Ajustes belongs to a group: without any, there's nothing to set yet.
  if (groups.length === 0) return null;
  return (
    <Link
      href="/ajustes"
      aria-label="Ajustes"
      className={`grid size-11 place-items-center rounded-full border border-border bg-surface text-ink hover:bg-segment ${focusRing}`}
    >
      <Settings aria-hidden size={20} strokeWidth={2} />
    </Link>
  );
}

/** Home of everyone's groups, like the list of a Tricount. */
export default function GruposPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-5 pt-[calc(env(safe-area-inset-top)+18px)] pb-[calc(env(safe-area-inset-bottom)+24px)]">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[30px] leading-[1.1] font-bold tracking-[-0.5px] text-title">Tus grupos</h1>
        <Suspense fallback={<span className="size-11" />}>
          <SettingsLink />
        </Suspense>
      </div>
      <Suspense fallback={<div className="h-48 rounded-card bg-surface" />}>
        <Groups />
      </Suspense>
      <Link href="/grupos/nuevo" className={`${primaryButtonClass} mt-auto gap-2`}>
        <Plus aria-hidden size={20} strokeWidth={2} />
        Nuevo grupo
      </Link>
    </main>
  );
}
