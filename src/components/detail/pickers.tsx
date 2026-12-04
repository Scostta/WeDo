"use client";

import { useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import { Sheet } from "@/components/Sheet";
import { Switch } from "@/components/Switch";
import { focusRing, inputBase, labelClass, primaryButtonBase, secondaryButtonClass } from "@/components/ui";
import { fromLocalInputs, localDate, toLocalInputs } from "@/lib/dates";
import type { RepeatRule } from "@/lib/recurrence";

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

/** A sheet with a list of options; picking one saves it and closes. */
export function OptionsSheet<T>({
  title,
  options,
  value,
  onPick,
  onClose,
}: {
  title: string;
  options: Option<T>[];
  value: T;
  onPick: (value: T) => void;
  onClose: () => void;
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
    </Sheet>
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
