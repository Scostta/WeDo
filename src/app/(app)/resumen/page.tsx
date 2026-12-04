import type { Metadata } from "next";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Header } from "@/components/Header";
import { focusRing } from "@/components/ui";

export const metadata: Metadata = { title: "Resumen" };

const arrowButton = `grid size-11 shrink-0 place-items-center rounded-xl text-ink-2 hover:bg-segment ${focusRing}`;

export default function ResumenPage() {
  return (
    <Header title="Resumen">
      <button type="button" aria-label="Semana anterior" className={arrowButton}>
        <ChevronLeft aria-hidden size={22} strokeWidth={2} />
      </button>
      <p className="flex-1 text-center text-sm font-semibold text-ink">Esta semana</p>
      <button type="button" aria-label="Semana siguiente" className={arrowButton}>
        <ChevronRight aria-hidden size={22} strokeWidth={2} />
      </button>
    </Header>
  );
}
