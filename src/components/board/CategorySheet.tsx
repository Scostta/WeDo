"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { saveCategories } from "@/app/actions/categories";
import { Sheet } from "@/components/Sheet";
import {
  focusRing,
  inputBase,
  primaryButtonBase,
  secondaryButtonClass,
  sheetLabelClass,
} from "@/components/ui";
import type { BoardCategory } from "@/lib/board";
import { CATEGORY_CHIP, CATEGORY_COLOR_NAME, CATEGORY_COLORS, CATEGORY_DOT, type CategoryColor } from "@/lib/colors";

type Draft = { key: string; id?: string; name: string; color: CategoryColor };

const nextColor = (c: CategoryColor) => CATEGORY_COLORS[(CATEGORY_COLORS.indexOf(c) + 1) % CATEGORY_COLORS.length]!;
const plural = (n: number) => (n === 1 ? "1 tarea" : `${n} tareas`);

/**
 * «Categorías» sheet: rename, change color (tap the swatch), delete and add.
 * Nothing is saved until «Guardar cambios».
 */
export function CategorySheet({
  categories,
  taskCounts,
  focusNew = false,
  onClose,
}: {
  categories: BoardCategory[];
  /** Tasks per category id. */
  taskCounts: Record<string, number>;
  focusNew?: boolean;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<Draft[]>(() => categories.map((c) => ({ key: c.id, ...c })));
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState<CategoryColor>("lime");
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  const update = (key: string, patch: Partial<Draft>) =>
    setDraft(draft.map((d) => (d.key === key ? { ...d, ...patch } : d)));

  function add() {
    const name = newName.trim();
    if (!name) return;
    setDraft([...draft, { key: `new-${Date.now()}`, name, color: newColor }]);
    setNewName("");
  }

  function save() {
    setError(null);
    startSaving(async () => {
      // A name typed in «Nueva categoría» counts even without «Añadir». An existing
      // category left without a name is sent as is: the server asks for one
      // instead of deleting it (only the trash button deletes).
      const pending = newName.trim() ? [{ name: newName.trim(), color: newColor }] : [];
      const result = await saveCategories([
        ...draft.filter((d) => d.id || d.name.trim()).map((d) => ({ id: d.id, name: d.name, color: d.color })),
        ...pending,
      ]);
      if (result.error) setError(result.error);
      else onClose();
    });
  }

  return (
    <Sheet
      title="Categorías"
      onClose={onClose}
      action={<span className="text-[13px] text-ink-2">{draft.length === 1 ? "1 categoría" : `${draft.length} categorías`}</span>}
      footer={
        <>
          <button type="button" onClick={onClose} className={`${secondaryButtonClass} flex-1`}>
            Cancelar
          </button>
          <button type="button" onClick={save} disabled={saving} className={`${primaryButtonBase} h-12 flex-[1.6] text-[15px]`}>
            {saving ? "Guardando…" : "Guardar cambios"}
          </button>
        </>
      }
    >
      <ul aria-label="Tus categorías" className="flex flex-col gap-2 pt-2">
        {draft.map((d) => (
          <li key={d.key} className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => update(d.key, { color: nextColor(d.color) })}
              aria-label={`Color ${CATEGORY_COLOR_NAME[d.color]} de ${d.name || "la categoría"}, tocar para cambiar`}
              className={`grid size-11 shrink-0 place-items-center rounded-xl ${CATEGORY_CHIP[d.color]} ${focusRing}`}
            >
              <span aria-hidden className={`size-[18px] rounded ${CATEGORY_DOT[d.color]}`} />
            </button>
            <input
              value={d.name}
              onChange={(e) => update(d.key, { name: e.target.value })}
              maxLength={40}
              aria-label="Nombre de la categoría"
              className={`${inputBase} h-11 min-w-0 flex-1 bg-bg text-base`}
            />
            <span className="w-12 shrink-0 text-center text-xs leading-tight text-ink-2">
              {d.id ? plural(taskCounts[d.id] ?? 0) : "Nueva"}
            </span>
            <button
              type="button"
              onClick={() => setDraft(draft.filter((x) => x.key !== d.key))}
              aria-label={`Borrar categoría ${d.name}`}
              className={`grid size-11 shrink-0 place-items-center rounded-xl text-danger hover:bg-danger-bg ${focusRing}`}
            >
              <Trash2 aria-hidden size={20} strokeWidth={2} />
            </button>
          </li>
        ))}
      </ul>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
        className="mt-4 flex flex-col gap-3 rounded-card border-[1.5px] border-dashed border-border p-4"
      >
        <label htmlFor="new-category" className={sheetLabelClass}>
          NUEVA CATEGORÍA
        </label>
        <div className="flex gap-2">
          <input
            id="new-category"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            maxLength={40}
            placeholder="Ej. Mascotas"
            data-autofocus={focusNew || undefined}
            className={`${inputBase} h-11 min-w-0 flex-1 bg-surface text-base`}
          />
          <button
            type="submit"
            className={`inline-flex h-11 items-center rounded-xl bg-ink px-4 text-sm font-semibold text-white disabled:opacity-60 ${focusRing}`}
          >
            Añadir
          </button>
        </div>
        <div role="radiogroup" aria-label="Color de la nueva categoría" className="flex flex-wrap items-center">
          <span aria-hidden className="mr-1 text-[13px] text-ink-2">
            Color
          </span>
          {CATEGORY_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={newColor === c}
              aria-label={`Color ${CATEGORY_COLOR_NAME[c]}`}
              onClick={() => setNewColor(c)}
              className={`grid size-11 place-items-center rounded-full ${focusRing}`}
            >
              <span
                className={`size-8 rounded-full ${CATEGORY_DOT[c]} ${
                  newColor === c ? "ring-2 ring-ink ring-offset-2" : "ring-1 ring-border ring-offset-2"
                }`}
              />
            </button>
          ))}
        </div>
      </form>

      <p className="mt-3 text-xs leading-relaxed text-ink-2">
        Si borras una categoría, sus tareas pasan a «Sin categoría». Toca el color para cambiarlo.
      </p>
      {error ? (
        <p role="alert" className="mt-2 text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
    </Sheet>
  );
}
