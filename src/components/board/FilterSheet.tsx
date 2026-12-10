"use client";

import { useState } from "react";
import { Check, Pencil, Users } from "lucide-react";
import { Avatar, UNASSIGNED_LABEL } from "@/components/Avatar";
import { Sheet } from "@/components/Sheet";
import { segmentClass, segmentGroupClass } from "@/components/segmented";
import { focusRing, primaryButtonBase, secondaryButtonClass, sheetLabelClass, textButtonBase, textButtonClass } from "@/components/ui";
import { DEFAULT_FILTERS, UNASSIGNED, type Filters } from "@/lib/board";
import { CATEGORY_CHIP, CATEGORY_DOT } from "@/lib/colors";
import { useBoard } from "./BoardProvider";

const STATUSES: { value: Filters["status"]; label: string }[] = [
  { value: "all", label: "Todas" },
  { value: "pending", label: "Pendientes" },
  { value: "done", label: "Hechas" },
];

const tile = (on: boolean) =>
  `flex h-[72px] w-16 shrink-0 flex-col items-center justify-center gap-1 rounded-[14px] border text-[11px] font-medium ${
    on ? "border-2 border-primary bg-primary-tint-soft text-ink" : "border-border bg-surface text-ink-2"
  } ${focusRing}`;

/** «Filtros» sheet: person, category and status. Changes apply on «Aplicar filtros». */
export function FilterSheet({ onClose, onEditCategories }: { onClose: () => void; onEditCategories: () => void }) {
  const { filters, setFilters, members, categories, me, memberName, memberPhoto } = useBoard();
  const [draft, setDraft] = useState<Filters>(filters);
  const set = (patch: Partial<Filters>) => setDraft({ ...draft, ...patch });
  const others = members.filter((m) => m.userId !== me);

  return (
    <Sheet
      title="Filtros"
      onClose={onClose}
      action={
        <button type="button" onClick={() => setDraft(DEFAULT_FILTERS)} className={textButtonClass}>
          Limpiar todo
        </button>
      }
      footer={
        <>
          <button type="button" onClick={onClose} className={`${secondaryButtonClass} flex-1`}>
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => {
              setFilters(draft);
              onClose();
            }}
            className={`${primaryButtonBase} h-12 flex-[1.6] text-[15px]`}
          >
            Aplicar filtros
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-5 pt-2">
        <fieldset className="flex flex-col gap-2.5">
          <legend className={`${sheetLabelClass} mb-2.5`}>PERSONA</legend>
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
            <button type="button" aria-pressed={draft.person === "all"} onClick={() => set({ person: "all" })} className={tile(draft.person === "all")}>
              <span className="grid size-9 place-items-center rounded-full bg-avatar text-ink">
                <Users aria-hidden size={18} strokeWidth={2} />
              </span>
              Todos
            </button>
            <button type="button" aria-pressed={draft.person === "me"} onClick={() => set({ person: "me" })} className={tile(draft.person === "me")}>
              <Avatar name={memberName(me)} photo={memberPhoto(me)} size={36} />
              Yo
            </button>
            {others.map((m) => (
              <button
                key={m.userId}
                type="button"
                aria-pressed={draft.person === m.userId}
                onClick={() => set({ person: m.userId })}
                className={tile(draft.person === m.userId)}
              >
                <Avatar name={m.displayName} photo={m.photo} size={36} />
                <span className="max-w-full truncate px-1">{m.displayName}</span>
              </button>
            ))}
            <button
              type="button"
              aria-pressed={draft.person === UNASSIGNED}
              onClick={() => set({ person: UNASSIGNED })}
              className={tile(draft.person === UNASSIGNED)}
            >
              <Avatar name={null} size={36} />
              <span className="max-w-full truncate px-1">{UNASSIGNED_LABEL}</span>
            </button>
          </div>
        </fieldset>

        <fieldset className="flex flex-col">
          <div className="mb-2.5 flex items-center justify-between">
            <legend className={sheetLabelClass}>CATEGORÍA</legend>
            <button type="button" onClick={onEditCategories} className={`${textButtonBase} -mr-3 gap-1.5 px-3 text-[13px]`}>
              <Pencil aria-hidden size={14} strokeWidth={2} />
              Editar categorías
            </button>
          </div>
          <div className="flex flex-wrap gap-x-2">
            <button
              type="button"
              aria-pressed={draft.category === "all"}
              onClick={() => set({ category: "all" })}
              className={`flex h-11 items-center ${focusRing} rounded-full`}
            >
              <span
                className={`flex h-9 items-center rounded-full border bg-surface px-3.5 text-sm font-semibold text-ink ${
                  draft.category === "all" ? "border-2 border-ink" : "border-border"
                }`}
              >
                Todas
              </span>
            </button>
            {categories.map((c) => {
              const on = draft.category === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => set({ category: c.id })}
                  className={`flex h-11 items-center ${focusRing} rounded-full`}
                >
                  <span
                    className={`flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold ${CATEGORY_CHIP[c.color]} ${
                      on ? "border-2 border-current" : ""
                    }`}
                  >
                    <span aria-hidden className={`size-1.5 rounded-full ${CATEGORY_DOT[c.color]}`} />
                    {c.name}
                    {on ? <Check aria-hidden size={14} strokeWidth={2.5} /> : null}
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="flex flex-col">
          <legend className={`${sheetLabelClass} mb-2.5`}>ESTADO</legend>
          <div className={`${segmentGroupClass} w-full`}>
            {STATUSES.map((s) => (
              <button
                key={s.value}
                type="button"
                aria-pressed={draft.status === s.value}
                onClick={() => set({ status: s.value })}
                className={segmentClass(draft.status === s.value)}
              >
                {s.label}
              </button>
            ))}
          </div>
        </fieldset>
      </div>
    </Sheet>
  );
}
