"use client";

import { useState, useTransition } from "react";
import { updateGroup } from "@/app/actions/groups";
import { GroupIconPicker } from "./GroupIconPicker";
import { inputBase } from "./ui";

/**
 * Grupo › Miembros, at the top: the group's icon and name, edited in place.
 * The name is saved when leaving the field (or Enter); the icon, when picked.
 */
export function GroupEditor({ groupId, name, icon }: { groupId: string; name: string; icon: string }) {
  const [value, setValue] = useState(name);
  const [currentIcon, setCurrentIcon] = useState(icon);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function save(patch: { name?: string; icon?: string }) {
    setError(null);
    setStatus(null);
    start(async () => {
      const result = await updateGroup(groupId, patch).catch(() => ({ error: "No se ha podido guardar. Vuelve a probar." }));
      if (result.error) setError(result.error);
      else setStatus("Guardado");
    });
  }

  return (
    <section aria-label="Nombre e icono del grupo" className="flex flex-col gap-2 rounded-card border border-border bg-surface p-3.5">
      <div className="flex items-center gap-3">
        <GroupIconPicker
          id={groupId}
          name={value}
          icon={currentIcon}
          disabled={pending}
          onPick={(next) => {
            if (next === currentIcon) return;
            setCurrentIcon(next);
            save({ icon: next });
          }}
        />
        <input
          aria-label="Nombre del grupo"
          value={value}
          maxLength={60}
          onChange={(e) => setValue(e.target.value)}
          onBlur={() => {
            const next = value.trim();
            if (!next) setValue(name);
            else if (next !== name) save({ name: next });
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          className={`${inputBase} h-12 flex-1 bg-bg text-[17px] font-semibold`}
        />
      </div>
      <p aria-live="polite" className={`text-xs empty:hidden ${error ? "font-medium text-danger" : "text-ink-2"}`}>
        {error ?? (pending ? "Guardando…" : status ?? "")}
      </p>
    </section>
  );
}
