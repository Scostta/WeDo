import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { DeviceLinkCard } from "@/components/settings/DeviceLinkCard";
import { Help } from "@/components/settings/Help";
import { PushCard } from "@/components/settings/PushCard";
import { SettingsForm } from "@/components/settings/SettingsForm";
import { focusRing, sheetLabelClass } from "@/components/ui";
import { getActiveGroup, getMembers } from "@/lib/groups";
import { getPrefs } from "@/lib/inbox";
import { createClient } from "@/lib/pb/server";

export const metadata: Metadata = { title: "Ajustes" };

async function Settings() {
  const [prefs, { active }] = await Promise.all([getPrefs(), getActiveGroup()]);
  const pb = await createClient();
  const [categories, members] = await Promise.all([
    pb.collection("categories").getList(1, 1, { filter: pb.filter("group = {:group}", { group: active.id }), fields: "id" }),
    getMembers(active.id),
  ]);

  const link = `flex min-h-12 items-center justify-between gap-3 border-divider px-3.5 text-[15px] font-medium text-ink not-first:border-t ${focusRing}`;

  return (
    <>
      <SettingsForm initial={prefs} />
      <section aria-labelledby="group" className="flex flex-col gap-2">
        <h2 id="group" className={`${sheetLabelClass} px-1`}>
          GRUPO · {active.name.toUpperCase()}
        </h2>
        <div className="rounded-card border border-border bg-surface">
          <Link href="/grupo?vista=categorias" className={link}>
            Categorías
            <span className="flex items-center gap-1 text-sm text-ink-2">
              {categories.totalItems}
              <ChevronRight aria-hidden size={16} />
            </span>
          </Link>
          <Link href="/grupo" className={link}>
            Miembros
            <span className="flex items-center gap-1 text-sm text-ink-2">
              {members.length}
              <ChevronRight aria-hidden size={16} />
            </span>
          </Link>
        </div>
      </section>
    </>
  );
}

export default function AjustesPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-5 pt-[calc(env(safe-area-inset-top)+12px)] pb-10">
      <div className="flex items-center gap-1">
        <Link
          href="/tareas"
          aria-label="Volver"
          className={`-ml-3 grid size-11 place-items-center rounded-full text-ink hover:bg-segment ${focusRing}`}
        >
          <ChevronLeft aria-hidden size={26} strokeWidth={2} />
        </Link>
        <h1 className="text-[30px] leading-[1.1] font-bold tracking-[-0.5px] text-title">Ajustes</h1>
      </div>

      <section aria-labelledby="device" className="flex flex-col gap-2">
        <h2 id="device" className={`${sheetLabelClass} px-1`}>
          AVISOS EN ESTE DISPOSITIVO
        </h2>
        <PushCard />
      </section>

      <section aria-labelledby="account" className="flex flex-col gap-2">
        <h2 id="account" className={`${sheetLabelClass} px-1`}>
          TU CUENTA
        </h2>
        <DeviceLinkCard />
      </section>

      <Suspense fallback={<div className="h-96 rounded-card bg-surface" />}>
        <Settings />
      </Suspense>

      <Help />
    </main>
  );
}
