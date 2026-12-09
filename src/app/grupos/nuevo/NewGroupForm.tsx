"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { Plus, X } from "lucide-react";
import { createGroup, type ShareInfo } from "@/app/actions/groups";
import { Avatar } from "@/components/Avatar";
import { GroupIconHint, GroupIconPicker } from "@/components/GroupIconPicker";
import { ShareGroup } from "@/components/ShareGroup";
import { focusRing, inputClass, labelClass, primaryButtonClass, secondaryButtonClass, textButtonClass } from "@/components/ui";
import { MAX_PARTICIPANTS } from "@/lib/participants";

type Row = { key: number; name: string };

/**
 * Step 1: the group's name, mine and the others'. Step 2: share the link or
 * the QR. Each person picks their own name when they open the link.
 */
export function NewGroupForm({ defaultMyName, cancelHref }: { defaultMyName: string; cancelHref: string }) {
  const [name, setName] = useState("");
  const [myName, setMyName] = useState(defaultMyName);
  const [rows, setRows] = useState<Row[]>([{ key: 0, name: "" }]);
  const [error, setError] = useState<string | null>(null);
  const [icon, setIcon] = useState("");
  const [share, setShare] = useState<ShareInfo | null>(null);
  const [groupId, setGroupId] = useState("");
  const [pending, startTransition] = useTransition();
  const nextKey = useRef(1);
  const list = useRef<HTMLUListElement>(null);

  function addRow(after?: number) {
    if (rows.length >= MAX_PARTICIPANTS) return;
    const key = nextKey.current++;
    setRows((r) => {
      const at = after === undefined ? r.length : r.findIndex((x) => x.key === after) + 1;
      return [...r.slice(0, at), { key, name: "" }, ...r.slice(at)];
    });
    // Focus the new field once it's rendered.
    requestAnimationFrame(() => list.current?.querySelector<HTMLInputElement>(`[data-key="${key}"]`)?.focus());
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await createGroup({ name, icon, myName, participants: rows.map((r) => r.name) }).catch(() => ({
        error: "No hemos podido crear el grupo. Vuelve a probar.",
      }));
      if ("error" in result) setError(result.error);
      else {
        setGroupId(result.groupId);
        setShare(result.share);
      }
    });
  }

  if (share) {
    return (
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <h1 className="text-[26px] leading-tight font-bold tracking-[-0.3px] text-title">«{share.name}» está listo</h1>
          <p className="text-[15px] text-ink-2">Pásales el enlace o que escaneen el QR. Cada uno elegirá su nombre.</p>
        </div>
        <ShareGroup share={share} qrOpen />
        {/* /listo: on an iPhone in Safari, it shows how to install the app first. */}
        <a href={`/listo?grupo=${groupId}`} className={secondaryButtonClass}>
          Ir al grupo
        </a>
      </div>
    );
  }

  const named = rows.filter((r) => r.name.trim()).length;

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <h1 className="text-[26px] leading-tight font-bold tracking-[-0.3px] text-title">Nuevo grupo</h1>
      <div className="flex flex-col gap-2">
        <label htmlFor="group-name" className={labelClass}>
          Nombre del grupo
        </label>
        <div className="flex items-center gap-3">
          <GroupIconPicker id="" name={name} icon={icon} onPick={setIcon} />
          <input
            id="group-name"
            required
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Casa, Familia, Viaje a Lisboa…"
            className={`${inputClass} flex-1`}
          />
        </div>
        <GroupIconHint />
      </div>
      <label className="flex flex-col gap-2">
        <span className={labelClass}>Tu nombre</span>
        <input
          required
          maxLength={40}
          autoComplete="given-name"
          value={myName}
          onChange={(e) => setMyName(e.target.value)}
          placeholder="Patricia"
          className={inputClass}
        />
      </label>

      <fieldset className="flex flex-col gap-2">
        <legend className={`${labelClass} mb-2`}>Participantes</legend>
        <p className="-mt-1 mb-1 text-[13px] text-ink-2">
          Puedes repartirles tareas desde ya. Cuando abran el enlace, elegirán su nombre.
        </p>
        <ul ref={list} className="flex flex-col gap-2">
          {rows.map((row, i) => (
            <li key={row.key} className="flex items-center gap-2">
              <Avatar name={row.name || "?"} pending size={36} />
              <input
                data-key={row.key}
                aria-label={`Participante ${i + 1}`}
                maxLength={40}
                value={row.name}
                enterKeyHint="next"
                onChange={(e) => setRows((r) => r.map((x) => (x.key === row.key ? { ...x, name: e.target.value } : x)))}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    if (row.name.trim()) addRow(row.key);
                  }
                }}
                placeholder="Nombre"
                className={`${inputClass} flex-1`}
              />
              <button
                type="button"
                aria-label={row.name.trim() ? `Quitar a ${row.name.trim()}` : `Quitar participante ${i + 1}`}
                onClick={() => setRows((r) => (r.length === 1 ? [{ key: nextKey.current++, name: "" }] : r.filter((x) => x.key !== row.key)))}
                className={`grid size-11 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-segment ${focusRing}`}
              >
                <X aria-hidden size={18} strokeWidth={2} />
              </button>
            </li>
          ))}
        </ul>
        {rows.length < MAX_PARTICIPANTS ? (
          <button type="button" onClick={() => addRow()} className={`${textButtonClass} gap-1.5 self-start`}>
            <Plus aria-hidden size={18} strokeWidth={2} />
            Añadir participante
          </button>
        ) : null}
      </fieldset>

      {error ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
      <div className="flex flex-col gap-2">
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "Creando…" : named > 0 ? `Crear grupo de ${named + 1}` : "Crear grupo"}
        </button>
        <Link href={cancelHref} className={textButtonClass}>
          Cancelar
        </Link>
      </div>
    </form>
  );
}
