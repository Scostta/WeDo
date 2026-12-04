"use client";

import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { CategorySheet } from "@/components/board/CategorySheet";
import { CategoryPill } from "@/components/CategoryPill";
import { focusRing } from "@/components/ui";
import type { BoardCategory } from "@/lib/board";
import { CATEGORY_DOT } from "@/lib/colors";

/** Grupo › Categorías: progress per category; the pencil and «Nueva categoría» open the editor. */
export function CategoriesPanel({
  categories,
  total,
  done,
}: {
  categories: BoardCategory[];
  total: Record<string, number>;
  done: Record<string, number>;
}) {
  const [editor, setEditor] = useState<"edit" | "new" | null>(null);

  return (
    <>
      {categories.length > 0 ? (
        <ul aria-label="Categorías" className="rounded-card border border-border bg-surface">
          {categories.map((c) => {
            const all = total[c.id] ?? 0;
            const finished = done[c.id] ?? 0;
            return (
              <li key={c.id} className="flex items-center gap-3 border-divider py-2 pr-1.5 pl-3.5 not-first:border-t">
                <CategoryPill name={c.name} color={c.color} />
                <div className="flex flex-1 flex-col items-end gap-1">
                  <span className="text-xs text-ink-2">
                    {finished} de {all} hechas
                  </span>
                  <div
                    role="progressbar"
                    aria-label={`${c.name}: ${finished} de ${all} hechas`}
                    aria-valuemin={0}
                    aria-valuemax={all}
                    aria-valuenow={finished}
                    className="h-1.5 w-full max-w-[120px] overflow-hidden rounded-full bg-divider"
                  >
                    <div
                      className={`h-full rounded-full ${CATEGORY_DOT[c.color]}`}
                      style={{ width: `${all ? (finished / all) * 100 : 0}%` }}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditor("edit")}
                  aria-label={`Editar categoría ${c.name}`}
                  className={`grid size-11 shrink-0 place-items-center rounded-xl text-ink-2 hover:bg-segment ${focusRing}`}
                >
                  <Pencil aria-hidden size={18} strokeWidth={2} />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-ink-2">Todavía no hay categorías. Sin ellas, las tareas van a «Sin categoría».</p>
      )}
      <button
        type="button"
        onClick={() => setEditor("new")}
        className={`flex h-[52px] items-center justify-center gap-2 rounded-card border-[1.5px] border-dashed border-ink-3/60 text-[15px] font-semibold text-ink ${focusRing}`}
      >
        <Plus aria-hidden size={18} strokeWidth={2} />
        Nueva categoría
      </button>
      {editor ? (
        <CategorySheet
          categories={categories}
          taskCounts={total}
          focusNew={editor === "new"}
          onClose={() => setEditor(null)}
        />
      ) : null}
    </>
  );
}
