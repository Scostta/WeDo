"use client";

import { useState } from "react";
import { ListFilter, X } from "lucide-react";
import { CATEGORY_CHIP } from "@/lib/colors";
import { activeFilterCount, countByCategory, DEFAULT_FILTERS, UNASSIGNED, type Filters } from "@/lib/board";
import { UNASSIGNED_LABEL } from "@/components/Avatar";
import { segmentClass, segmentGroupClass } from "@/components/segmented";
import { focusRing, textButtonBase } from "@/components/ui";
import { CategorySheet } from "./CategorySheet";
import { FilterSheet } from "./FilterSheet";
import { useBoard } from "./BoardProvider";

const STATUS_NAME = { pending: "Pendientes", done: "Hechas" } as const;

/** Second header row of «Tareas»: Mías/Todos, filters button and active filter chips. */
export function BoardControls() {
  const { filters, setFilters, categories, tasks, memberName } = useBoard();
  const [open, setOpen] = useState<"filters" | "categories" | null>(null);
  const count = activeFilterCount(filters);
  const set = (patch: Partial<Filters>) => setFilters({ ...filters, ...patch });

  const chips: { key: string; label: string; className: string; remove: () => void }[] = [];
  if (filters.person !== "all" && filters.person !== "me") {
    chips.push({
      key: "person",
      label: filters.person === UNASSIGNED ? UNASSIGNED_LABEL : memberName(filters.person),
      className: "border border-border bg-surface text-ink",
      remove: () => set({ person: "all" }),
    });
  }
  const category = categories.find((c) => c.id === filters.category);
  if (category) {
    chips.push({
      key: "category",
      label: category.name,
      className: CATEGORY_CHIP[category.color],
      remove: () => set({ category: "all" }),
    });
  }
  if (filters.status !== "all") {
    chips.push({
      key: "status",
      label: STATUS_NAME[filters.status],
      className: "border border-border bg-surface text-ink",
      remove: () => set({ status: "all" }),
    });
  }

  return (
    <div className="flex w-full flex-col gap-1">
      <div className="flex items-center gap-2">
        <div role="group" aria-label="Qué tareas ver" className={segmentGroupClass}>
          <button
            type="button"
            aria-pressed={filters.person === "me"}
            onClick={() => set({ person: "me" })}
            className={segmentClass(filters.person === "me")}
          >
            Mías
          </button>
          <button
            type="button"
            aria-pressed={filters.person === "all"}
            onClick={() => set({ person: "all" })}
            className={segmentClass(filters.person === "all")}
          >
            Todos
          </button>
        </div>
        <button
          type="button"
          onClick={() => setOpen("filters")}
          aria-label={count ? `Filtros, ${count} ${count === 1 ? "activo" : "activos"}` : "Filtros"}
          className={`relative grid size-11 shrink-0 place-items-center rounded-xl border ${
            count ? "border-ink bg-ink text-white" : "border-border bg-surface text-ink"
          } ${focusRing}`}
        >
          <ListFilter aria-hidden size={20} strokeWidth={2} />
          {count ? (
            <span
              aria-hidden
              className="absolute top-1 right-1 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-semibold text-white ring-2 ring-ink"
            >
              {count}
            </span>
          ) : null}
        </button>
      </div>

      {chips.length > 0 ? (
        <div className="flex flex-wrap items-center gap-x-1.5">
          {chips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={chip.remove}
              aria-label={`Quitar filtro ${chip.label}`}
              className={`flex h-11 items-center rounded-full ${focusRing}`}
            >
              <span className={`flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-semibold ${chip.className}`}>
                {chip.label}
                <X aria-hidden size={14} strokeWidth={2.5} />
              </span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => setFilters({ ...DEFAULT_FILTERS, person: filters.person === "me" ? "me" : "all" })}
            className={`${textButtonBase} px-1.5 text-[13px]`}
          >
            Limpiar
          </button>
        </div>
      ) : null}

      {open === "filters" ? (
        <FilterSheet
          onClose={() => setOpen(null)}
          onEditCategories={() => setOpen("categories")}
        />
      ) : null}
      {open === "categories" ? (
        <CategorySheet categories={categories} taskCounts={countByCategory(tasks).total} onClose={() => setOpen(null)} />
      ) : null}
    </div>
  );
}
