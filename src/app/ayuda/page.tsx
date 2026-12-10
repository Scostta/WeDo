import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { Help } from "@/components/settings/Help";
import { focusRing } from "@/components/ui";

export const metadata: Metadata = { title: "Ayuda" };

/** Ayuda: the frequent questions, on their own page (the profile menu's «Ayuda»). */
export default function AyudaPage() {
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
        <h1 className="text-[30px] leading-[1.1] font-bold tracking-[-0.5px] text-title">Ayuda</h1>
      </div>

      <Help />
    </main>
  );
}
