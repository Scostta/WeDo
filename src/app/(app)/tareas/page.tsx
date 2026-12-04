import type { Metadata } from "next";
import { SlidersHorizontal } from "lucide-react";
import { Header } from "@/components/Header";
import { SegmentedControl } from "@/components/SegmentedControl";

export const metadata: Metadata = { title: "Tareas" };

export default function TareasPage() {
  return (
    <Header title="Tareas">
      <SegmentedControl
        label="Qué tareas ver"
        options={[
          { value: "mine", label: "Mías" },
          { value: "all", label: "Todos" },
        ]}
        defaultValue="mine"
      />
      <button
        type="button"
        aria-label="Filtros"
        className="grid size-11 shrink-0 place-items-center rounded-full border border-border bg-surface text-ink-2 hover:bg-segment focus-visible:outline-2 focus-visible:outline-primary"
      >
        <SlidersHorizontal aria-hidden size={20} strokeWidth={1.75} />
      </button>
    </Header>
  );
}
