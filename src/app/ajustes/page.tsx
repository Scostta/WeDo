import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft, ChevronRight, CircleUserRound } from "lucide-react";
import { PushCard } from "@/components/settings/PushCard";
import { SettingsForm } from "@/components/settings/SettingsForm";
import { focusRing, sheetLabelClass } from "@/components/ui";
import { getPrefs } from "@/lib/inbox";

export const metadata: Metadata = { title: "Ajustes" };

async function Settings() {
  return <SettingsForm initial={await getPrefs()} />;
}

export default function AjustesPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-5 pt-[calc(env(safe-area-inset-top)+12px)] pb-10">
      <div className="flex items-center gap-1">
        <Link
          href="/"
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

      <Suspense fallback={<div className="h-96 rounded-card bg-surface" />}>
        <Settings />
      </Suspense>

      {/* Your photo, other devices and Claude live in Cuenta (also reachable from /grupos, without profile menu). */}
      <Link
        href="/cuenta"
        className={`flex min-h-14 items-center gap-3 rounded-card border border-border bg-surface px-4 text-[15px] font-medium text-ink ${focusRing}`}
      >
        <CircleUserRound aria-hidden size={20} className="text-ink-2" />
        <span className="flex-1">Tu cuenta: foto, otros dispositivos y Claude</span>
        <ChevronRight aria-hidden size={18} className="text-ink-2" />
      </Link>
    </main>
  );
}
