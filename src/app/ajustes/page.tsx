import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft } from "lucide-react";
import { Connections } from "@/components/settings/Connections";
import { DeviceLinkCard } from "@/components/settings/DeviceLinkCard";
import { PhotoCard } from "@/components/settings/PhotoCard";
import { PushCard } from "@/components/settings/PushCard";
import { SettingsForm } from "@/components/settings/SettingsForm";
import { focusRing, sheetLabelClass } from "@/components/ui";
import { getUser } from "@/lib/auth";
import { getMyGroups } from "@/lib/groups";
import { getPrefs } from "@/lib/inbox";

export const metadata: Metadata = { title: "Ajustes" };

async function Settings() {
  return <SettingsForm initial={await getPrefs()} />;
}

/** My photo; without one, the initial of my name in my first group. */
async function Photo() {
  const [user, groups] = await Promise.all([getUser(), getMyGroups()]);
  return <PhotoCard name={groups[0]?.displayName ?? "?"} photo={user.photo} />;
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

      <section aria-labelledby="account" className="flex flex-col gap-2">
        <h2 id="account" className={`${sheetLabelClass} px-1`}>
          TU CUENTA
        </h2>
        <Suspense fallback={<div className="h-36 rounded-card bg-surface" />}>
          <Photo />
        </Suspense>
        <DeviceLinkCard />
        <Suspense fallback={<div className="h-40 rounded-card bg-surface" />}>
          <Connections />
        </Suspense>
      </section>

      <Suspense fallback={<div className="h-96 rounded-card bg-surface" />}>
        <Settings />
      </Suspense>
    </main>
  );
}
