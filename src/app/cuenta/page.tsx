import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft } from "lucide-react";
import { Connections } from "@/components/settings/Connections";
import { DeviceLinkCard } from "@/components/settings/DeviceLinkCard";
import { PhotoCard } from "@/components/settings/PhotoCard";
import { focusRing, sheetLabelClass } from "@/components/ui";
import { getUser } from "@/lib/auth";
import { getMyGroups } from "@/lib/groups";

export const metadata: Metadata = { title: "Cuenta" };

/** My photo; without one, the initial of my name in my first group. */
async function Photo() {
  const [user, groups] = await Promise.all([getUser(), getMyGroups()]);
  return <PhotoCard name={groups[0]?.displayName ?? "?"} photo={user.photo} />;
}

/** Cuenta (the profile menu's «Tu cuenta»): my photo, this account on another device, and Claude. */
export default function CuentaPage() {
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
        <h1 className="text-[30px] leading-[1.1] font-bold tracking-[-0.5px] text-title">Cuenta</h1>
      </div>

      <Suspense fallback={<div className="h-36 rounded-card bg-surface" />}>
        <Photo />
      </Suspense>

      <section aria-labelledby="devices" className="flex flex-col gap-2">
        <h2 id="devices" className={`${sheetLabelClass} px-1`}>
          DISPOSITIVOS Y APPS
        </h2>
        <DeviceLinkCard />
        <Suspense fallback={<div className="h-40 rounded-card bg-surface" />}>
          <Connections />
        </Suspense>
      </section>
    </main>
  );
}
