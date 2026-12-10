"use client";

import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { Check, Plus } from "lucide-react";
import { createCategory } from "@/app/actions/categories";
import { Avatar, UNASSIGNED_LABEL } from "@/components/Avatar";
import { Sheet } from "@/components/Sheet";
import { Switch } from "@/components/Switch";
import { focusRing, inputBase, labelClass, primaryButtonBase, secondaryButtonClass } from "@/components/ui";
import type { BoardCategory } from "@/lib/board";
import { CATEGORY_DOT } from "@/lib/colors";
import { fromLocalInputs, localDate, toLocalInputs } from "@/lib/dates";
import type { RepeatRule } from "@/lib/recurrence";
import { useGroupId } from "@/lib/use-group";

export const REPEAT_LABEL: Record<RepeatRule | "none", string> = {
  none: "No se repite",
  daily: "Cada día",
  weekly: "Cada semana",
  monthly: "Cada mes",
};

export const REMIND_OPTIONS = [null, 0, 15, 30, 60, 1440] as const;

export function remindLabel(minutes: number | null): string {
  if (minutes === null) return "Sin aviso";
  if (minutes === 0) return "A la hora";
  if (minutes % 1440 === 0) return minutes === 1440 ? "1 día antes" : `${minutes / 1440} días antes`;
  if (minutes % 60 === 0) return minutes === 60 ? "1 h antes" : `${minutes / 60} h antes`;
  return `${minutes} min antes`;
}

type Option<T> = { value: T; label: string; leading?: ReactNode };

/** «Asignada a»: the group's members, then «Sin asignar» (null). */
export function assigneeOptions(members: { userId: string; displayName: string; photo: string | null }[]): Option<string | null>[] {
  return [
    ...members.map((m) => ({
      value: m.userId,
      label: m.displayName,
      leading: <Avatar name={m.displayName} photo={m.photo} size={30} />,
    })),
    { value: null, label: UNASSIGNED_LABEL, leading: <Avatar name={null} size={30} /> },
  ];
}

/** A sheet with a list of options; picking one saves it and closes. `children` go below the list. */
export function OptionsSheet<T>({
  title,
  options,
  value,
  onPick,
  onClose,
  children,
}: {
  title: string;
  options: Option<T>[];
  value: T;
  onPick: (value: T) => void;
  onClose: () => void;
  children?: ReactNode;
}) {
  return (
    <Sheet title={title} onClose={onClose}>
      <ul className="flex flex-col pt-1">
        {options.map((o) => {
          const on = o.value === value;
          return (
            <li key={String(o.value)}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => {
                  onPick(o.value);
                  onClose();
                }}
                className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-2.5 text-left text-[15px] font-medium ${
                  on ? "bg-primary-tint-soft" : "hover:bg-primary-tint-soft"
                } ${focusRing}`}
              >
                {o.leading}
                <span className="flex-1">{o.label}</span>
                {on ? <Check aria-hidden size={18} strokeWidth={2.5} className="text-primary" /> : null}
              </button>
            </li>
          );
        })}
      </ul>
      {children}
    </Sheet>
  );
}

/**
 * «Categoría» / «Mover a…»: the group's categories, «Sin categoría» and a
 * field to create a new one on the spot (random color, editable in Grupo).
 */
export function CategoryPickerSheet({
  title,
  categories,
  value,
  onPick,
  onCreated,
  onClose,
}: {
  title: string;
  categories: BoardCategory[];
  value: string | null;
  onPick: (categoryId: string | null) => void;
  /** The new category, so the caller can show it before the screen refreshes. */
  onCreated: (category: BoardCategory) => void;
  onClose: () => void;
}) {
  const groupId = useGroupId();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [creating, startCreating] = useTransition();

  function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!name.trim() || creating) return;
    setError(null);
    startCreating(async () => {
      const result = await createCategory(groupId, name).catch(() => ({ error: "No se ha podido crear la categoría.", category: undefined }));
      if (!result.category) {
        setError(result.error ?? "No se ha podido crear la categoría.");
        return;
      }
      onCreated(result.category);
      onPick(result.category.id);
      onClose();
    });
  }

  return (
    <OptionsSheet<string | null>
      title={title}
      value={value}
      options={[
        ...categories.map((c) => ({
          value: c.id as string | null,
          label: c.name,
          leading: <span aria-hidden className={`size-2.5 rounded-full ${CATEGORY_DOT[c.color]}`} />,
        })),
        { value: null, label: "Sin categoría", leading: <span aria-hidden className="size-2.5 rounded-full bg-ink-3" /> },
      ]}
      onPick={onPick}
      onClose={onClose}
    >
      <form onSubmit={create} className="mt-2 flex flex-col gap-2 border-t border-divider pt-3">
        <label htmlFor="picker-new-category" className={labelClass}>
          Nueva categoría
        </label>
        <div className="flex gap-2">
          <input
            id="picker-new-category"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={40}
            placeholder="Ej. Mascotas"
            enterKeyHint="done"
            className={`${inputBase} h-11 min-w-0 flex-1 bg-surface text-base`}
          />
          <button
            type="submit"
            disabled={!name.trim() || creating}
            className={`inline-flex h-11 items-center gap-1.5 rounded-xl bg-ink px-4 text-sm font-semibold text-white disabled:opacity-60 ${focusRing}`}
          >
            <Plus aria-hidden size={16} strokeWidth={2.5} />
            {creating ? "Creando…" : "Crear"}
          </button>
        </div>
        {error ? (
          <p role="alert" className="text-sm font-medium text-danger">
            {error}
          </p>
        ) : (
          <p className="text-xs text-ink-2">Le damos un color al azar. Puedes cambiarlo en Grupo › Categorías.</p>
        )}
      </form>
    </OptionsSheet>
  );
}

/** «Cuándo»: shortcuts, native date/time inputs (Madrid time), «Todo el día» and «Sin fecha». */
export function WhenSheet({
  dueAt,
  allDay,
  now,
  onSave,
  onClose,
}: {
  dueAt: string | null;
  allDay: boolean;
  now: Date;
  onSave: (value: { dueAt: string | null; allDay: boolean }) => void;
  onClose: () => void;
}) {
  const initial = dueAt ? toLocalInputs(dueAt) : { date: localDate(now), time: "09:00" };
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time);
  const [wholeDay, setWholeDay] = useState(dueAt ? allDay : false);

  function save(value: { dueAt: string | null; allDay: boolean }) {
    onSave(value);
    onClose();
  }

  const shortcut = (label: string, days: number) => {
    const target = localDate(now, days);
    return (
      <button
        type="button"
        aria-pressed={date === target}
        onClick={() => setDate(target)}
        className={`flex h-11 items-center rounded-full ${focusRing}`}
      >
        <span
          className={`flex h-9 items-center rounded-full border px-4 text-sm font-semibold ${
            date === target ? "border-primary bg-primary-tint-soft text-primary-strong" : "border-border bg-surface text-ink"
          }`}
        >
          {label}
        </span>
      </button>
    );
  };

  return (
    <Sheet
      title="Cuándo"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={() => save({ dueAt: null, allDay: false })} className={`${secondaryButtonClass} flex-1`}>
            Sin fecha
          </button>
          <button
            type="button"
            disabled={!date || (!wholeDay && !time)}
            onClick={() => save({ dueAt: fromLocalInputs(date, wholeDay ? null : time), allDay: wholeDay })}
            className={`${primaryButtonBase} h-12 flex-[1.6] text-[15px]`}
          >
            Guardar
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-4 pt-1">
        <div className="flex gap-2">
          {shortcut("Hoy", 0)}
          {shortcut("Mañana", 1)}
        </div>
        <label className="flex flex-col gap-2">
          <span className={labelClass}>Día</span>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={`${inputBase} h-12 bg-surface text-base`}
          />
        </label>
        <Switch label="Todo el día" checked={wholeDay} onChange={setWholeDay} />
        {wholeDay ? null : (
          <label className="flex flex-col gap-2">
            <span className={labelClass}>Hora</span>
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className={`${inputBase} h-12 bg-surface text-base`}
            />
          </label>
        )}
      </div>
    </Sheet>
  );
}
