"use client";

import { useState, useTransition } from "react";
import { Settings, Trash2 } from "lucide-react";
import { deleteGroup } from "@/app/actions/groups";
import type { Role } from "@/lib/groups";
import { sameName } from "@/lib/participants";
import { GroupEditor } from "./GroupEditor";
import { Sheet } from "./Sheet";
import { dangerMenuItemClass, focusRing, inputClass, sheetLabelClass } from "./ui";

export type GroupSettingsInfo = { id: string; name: string; icon: string; role: Role };

/** Borrar: only the admin, and only after typing the group's name. */
function DeleteGroup({ group }: { group: GroupSettingsInfo }) {
  const [asking, setAsking] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (group.role !== "admin") {
    return <p className="text-sm text-ink-2">Solo quien administra el grupo puede borrarlo.</p>;
  }
  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className={dangerMenuItemClass}>
        <Trash2 aria-hidden size={18} strokeWidth={2} />
        Borrar el grupo
      </button>
    );
  }
  const ok = sameName(typed, group.name);
  return (
    <form
      className="flex flex-col gap-3 rounded-card bg-danger-bg p-3.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ok) return;
        setError(null);
        start(async () => {
          const result = await deleteGroup(group.id, typed).catch(() => ({ error: "No se ha podido borrar. Vuelve a probar." }));
          if (result?.error) setError(result.error);
        });
      }}
    >
      <p className="text-sm text-danger">
        Se borrará «{group.name}» para todos: sus tareas, categorías y avisos. No se puede deshacer.
      </p>
      <label className="flex flex-col gap-2">
        <span className="text-sm font-semibold text-ink">Escribe «{group.name}» para confirmar</span>
        <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" className={inputClass} />
      </label>
      {error ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => {
            setAsking(false);
            setTyped("");
          }}
          className={`h-12 flex-1 rounded-xl border border-border bg-surface text-[15px] font-semibold text-ink ${focusRing}`}
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={!ok || pending}
          className={`h-12 flex-1 rounded-xl bg-danger text-[15px] font-semibold text-white disabled:opacity-50 ${focusRing}`}
        >
          {pending ? "Borrando…" : "Borrar para siempre"}
        </button>
      </div>
    </form>
  );
}

/** The group's settings: name and icon, and deleting it (admin). */
export function GroupSettingsSheet({ group, onClose }: { group: GroupSettingsInfo; onClose: () => void }) {
  return (
    <Sheet title="Ajustes del grupo" onClose={onClose}>
      <div className="flex flex-col gap-5 pt-1 pb-2">
        <GroupEditor groupId={group.id} name={group.name} icon={group.icon} />
        <div className="flex flex-col gap-2 border-t border-divider pt-4">
          <h3 className={sheetLabelClass}>BORRAR</h3>
          <DeleteGroup group={group} />
        </div>
      </div>
    </Sheet>
  );
}

/** The gear next to Miembros/Categorías in Grupo. */
export function GroupSettingsButton({ group }: { group: GroupSettingsInfo }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label="Ajustes del grupo"
        onClick={() => setOpen(true)}
        className={`grid size-[52px] shrink-0 place-items-center rounded-xl border border-border bg-surface text-ink hover:bg-segment ${focusRing}`}
      >
        <Settings aria-hidden size={20} strokeWidth={2} />
      </button>
      {open ? <GroupSettingsSheet group={group} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
