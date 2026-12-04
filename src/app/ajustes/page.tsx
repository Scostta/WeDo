import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { focusRing } from "@/components/ui";

export const metadata: Metadata = { title: "Ajustes" };

// Notification preferences, quiet hours and help arrive in phase 6.
export default function AjustesPage() {
  return (
    <main className="mx-auto min-h-dvh max-w-md px-5 pt-[calc(env(safe-area-inset-top)+12px)]">
      <Link
        href="/tareas"
        aria-label="Volver"
        className={`-ml-2 grid size-11 place-items-center rounded-full text-ink hover:bg-segment ${focusRing}`}
      >
        <ArrowLeft aria-hidden size={22} strokeWidth={2} />
      </Link>
      <h1 className="mt-1 text-[30px] leading-[1.1] font-bold tracking-[-0.5px] text-title">Ajustes</h1>
    </main>
  );
}
