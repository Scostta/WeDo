import type { Metadata } from "next";
import { ListFilter } from "lucide-react";
import { Header } from "@/components/Header";
import { SegmentedControl } from "@/components/SegmentedControl";
import { focusRing } from "@/components/ui";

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
      {/* Opens the filters modal in phase 2. */}
      <button
        type="button"
        aria-label="Filtros"
        className={`grid size-11 shrink-0 place-items-center rounded-xl border border-border bg-surface text-ink ${focusRing}`}
      >
        <ListFilter aria-hidden size={20} strokeWidth={2} />
      </button>
    </Header>
  );
}
