"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Check, Clock, Gift, MessageCircle, Sun, UserPlus } from "lucide-react";
import { savePrefs, type PrefsPatch } from "@/app/actions/notifications";
import { segmentClass } from "@/components/segmented";
import { Toast, useFlash } from "@/components/Toast";
import { focusRing, inputBase, sheetLabelClass } from "@/components/ui";
import type { MyPrefs } from "@/lib/inbox";

type Toggle = "on_assign" | "on_remind" | "on_done" | "on_comment" | "daily_digest" | "on_rewards";

const ROWS: { key: Toggle; title: string; description: string; icon: ReactNode }[] = [
  { key: "on_assign", title: "Me asignan una tarea", description: "Al momento, con opción de aceptar o reasignar", icon: <UserPlus size={18} /> },
  { key: "on_remind", title: "Recordatorio antes de que venza", description: "Según el tiempo que elijas abajo", icon: <Clock size={18} /> },
  { key: "on_done", title: "Alguien completa una tarea", description: "Solo de tareas en las que participo", icon: <Check size={18} /> },
  { key: "on_comment", title: "Comentarios", description: "Cuando alguien comenta en mis tareas", icon: <MessageCircle size={18} /> },
  { key: "daily_digest", title: "Resumen diario", description: "Cada mañana a las 9:00", icon: <Sun size={18} /> },
  { key: "on_rewards", title: "Premios", description: "Canjes, entregas y cambios de precio", icon: <Gift size={18} /> },
];

const REMIND = [
  { value: 15, label: "15 min" },
  { value: 30, label: "30 min" },
  { value: 60, label: "1 h" },
  { value: 1440, label: "1 día" },
];

/** On/off row: the whole row is the switch (role="switch", never a native checkbox). */
function SwitchRow({
  id,
  title,
  description,
  icon,
  checked,
  onChange,
}: {
  id: string;
  title: string;
  description: string;
  icon?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-describedby={`${id}-desc`}
      onClick={() => onChange(!checked)}
      className={`flex min-h-16 w-full items-center gap-3 border-divider px-3.5 py-3 text-left not-first:border-t ${focusRing}`}
    >
      {icon ? (
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-tint text-primary">
          {icon}
        </span>
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[15px] leading-snug font-medium text-ink">{title}</span>
        <span id={`${id}-desc`} className="text-xs text-ink-2">
          {description}
        </span>
      </span>
      <span aria-hidden className={`relative h-[30px] w-[52px] shrink-0 rounded-full transition-colors ${checked ? "bg-primary" : "bg-border"}`}>
        <span
          className={`absolute top-[3px] size-6 rounded-full bg-surface shadow transition-[left] ${checked ? "left-[25px]" : "left-[3px]"}`}
        />
      </span>
    </button>
  );
}

/** Ajustes › what notifies me, default reminder and quiet hours. Each change saves right away. */
export function SettingsForm({ initial }: { initial: MyPrefs }) {
  const [prefs, setPrefs] = useState(initial);
  const [, startTransition] = useTransition();
  const [error, setError] = useFlash();

  function save(patch: PrefsPatch) {
    const before = prefs;
    setPrefs({ ...prefs, ...patch } as MyPrefs);
    startTransition(async () => {
      const result = await savePrefs(patch).catch(() => ({ error: "No se ha podido guardar." }));
      if (result.error) {
        setPrefs(before);
        setError(result.error);
      }
    });
  }

  const quiet = Boolean(prefs.quiet_from && prefs.quiet_to);

  return (
    <>
      <section aria-labelledby="what" className="flex flex-col gap-2">
        <h2 id="what" className={`${sheetLabelClass} px-1`}>
          QUÉ ME AVISA
        </h2>
        <div className="rounded-card border border-border bg-surface">
          {ROWS.map((row) => (
            <SwitchRow
              key={row.key}
              id={row.key}
              title={row.title}
              description={row.description}
              icon={row.icon}
              checked={prefs[row.key]}
              onChange={(checked) => save({ [row.key]: checked })}
            />
          ))}
        </div>
      </section>

      <section aria-labelledby="remind" className="flex flex-col gap-2">
        <h2 id="remind" className={`${sheetLabelClass} px-1`}>
          RECORDATORIO POR DEFECTO
        </h2>
        <div role="group" aria-labelledby="remind" className="grid grid-cols-4 gap-1 rounded-xl bg-segment p-1">
          {REMIND.map((r) => (
            <button
              key={r.value}
              type="button"
              aria-pressed={prefs.default_remind_minutes === r.value}
              onClick={() => save({ default_remind_minutes: r.value })}
              className={segmentClass(prefs.default_remind_minutes === r.value)}
            >
              {r.label}
            </button>
          ))}
        </div>
        <p className="px-1 text-xs text-ink-2">Antes de que venza cada tarea. Se puede cambiar en cada una.</p>
      </section>

      <section aria-labelledby="quiet" className="flex flex-col gap-2">
        <h2 id="quiet" className={`${sheetLabelClass} px-1`}>
          NO MOLESTAR
        </h2>
        <div className="rounded-card border border-border bg-surface">
          <SwitchRow
            id="quiet-hours"
            title="Horario silencioso"
            description="Los avisos esperan hasta que acabe"
            checked={quiet}
            onChange={(on) => save(on ? { quiet_from: "23:00", quiet_to: "08:00" } : { quiet_from: null, quiet_to: null })}
          />
          {quiet ? (
            <div className="grid grid-cols-2 gap-2 px-3.5 pb-3.5">
              {(
                [
                  ["quiet_from", "Desde"],
                  ["quiet_to", "Hasta"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex flex-col items-center gap-0.5 rounded-xl border border-border bg-bg py-2">
                  <span className="text-xs text-ink-2">{label}</span>
                  <input
                    type="time"
                    value={prefs[key] ?? ""}
                    onChange={(e) => e.target.value && save({ [key]: e.target.value })}
                    className={`${inputBase} h-8 w-auto border-0 bg-transparent px-2 text-center text-base font-semibold`}
                  />
                </label>
              ))}
            </div>
          ) : null}
        </div>
      </section>
      <Toast message={error} aboveNav={false} />
    </>
  );
}
