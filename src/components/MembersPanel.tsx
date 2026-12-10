"use client";

import { useActionState, useState, useTransition } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { addParticipant, releaseParticipant, removeParticipant, setAdmin, type FormState } from "@/app/actions/groups";
import type { Member } from "@/lib/groups";
import { useGroupId } from "@/lib/use-group";
import { Avatar } from "./Avatar";
import { Sheet } from "./Sheet";
import { dangerMenuItemClass, focusRing, inputClass, primaryButtonBase, secondaryButtonClass } from "./ui";

function Count({ n }: { n: number }) {
  return (
    <div className="flex flex-col items-end gap-0.5">
      <span className="text-[15px] font-semibold">{n}</span>
      <span className="text-[11px] text-ink-2">{n === 1 ? "pendiente" : "pendientes"}</span>
    </div>
  );
}

function RowContent({ m, me }: { m: Member; me: boolean }) {
  return (
    <>
      <Avatar name={m.displayName} photo={m.photo} pending={!m.joined} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-[15px] font-medium">
          {m.displayName}
          {me ? " (tú)" : ""}
        </span>
        <span className="text-xs text-ink-2">
          {!m.joined ? "Aún no ha entrado" : m.role === "admin" ? "Admin" : "Miembro"}
        </span>
      </div>
      <Count n={m.pendingCount} />
    </>
  );
}

/**
 * What can be done with someone: make them admin (admins only), free someone
 * who changed phones, or remove a free participant.
 */
function MemberSheet({ member, iAmAdmin, onClose }: { member: Member; iAmAdmin: boolean; onClose: () => void }) {
  const groupId = useGroupId();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run(action: (groupId: string, memberId: string) => Promise<FormState>) {
    setError(null);
    start(async () => {
      const result = await action(groupId, member.memberId).catch(() => ({ error: "No se ha podido. Vuelve a probar." }));
      if (result.error) setError(result.error);
      else onClose();
    });
  }

  return (
    <Sheet title={member.displayName} onClose={onClose}>
      <div className="flex flex-col gap-4 pb-2">
        {member.joined && iAmAdmin ? (
          <div className="flex flex-col gap-2 border-b border-divider pb-4">
            <p className="text-[15px] text-ink-2">
              {member.role === "admin"
                ? `${member.displayName} administra el grupo: puede borrarlo y nombrar a otros admins.`
                : "Quien administra el grupo puede borrarlo y nombrar a otros admins."}
            </p>
            <button
              type="button"
              disabled={pending}
              onClick={() => run((g, m) => setAdmin(g, m, member.role !== "admin"))}
              className={secondaryButtonClass}
            >
              {member.role === "admin" ? `Quitar admin a ${member.displayName}` : `Hacer admin a ${member.displayName}`}
            </button>
          </div>
        ) : null}
        {member.joined ? (
          <>
            <p className="text-[15px] text-ink-2">
              ¿{member.displayName} ha cambiado de móvil o lo ha perdido? Quedará libre en este grupo, con sus tareas, y
              podrá volver a entrar eligiendo su nombre en el enlace del grupo.
            </p>
            <button type="button" disabled={pending} onClick={() => run(releaseParticipant)} className={secondaryButtonClass}>
              {pending ? "Un momento…" : `${member.displayName} ha cambiado de móvil`}
            </button>
          </>
        ) : (
          <>
            <p className="text-[15px] text-ink-2">
              {member.displayName} aún no ha abierto el enlace del grupo. Ya puedes repartirle tareas: las verá al entrar.
            </p>
            {member.taskCount > 0 ? (
              <p className="text-sm text-ink-2">Tiene tareas, así que para quitarle del grupo reasígnalas antes.</p>
            ) : (
              <button type="button" disabled={pending} onClick={() => run(removeParticipant)} className={dangerMenuItemClass}>
                {pending ? "Quitando…" : `Quitar a ${member.displayName} del grupo`}
              </button>
            )}
          </>
        )}
        {error ? (
          <p role="alert" className="text-sm font-medium text-danger">
            {error}
          </p>
        ) : null}
      </div>
    </Sheet>
  );
}

/** Grupo › Miembros: people (also the ones who haven't joined yet) and «Añadir participante». */
export function MembersPanel({ members, myId }: { members: Member[]; myId: string }) {
  const iAmAdmin = members.some((m) => m.userId === myId && m.role === "admin");
  const groupId = useGroupId();
  const [open, setOpen] = useState<Member | null>(null);
  const [adding, setAdding] = useState(false);
  const [state, add, saving] = useActionState(async (prev: FormState, data: FormData) => {
    const result = await addParticipant(groupId, prev, data);
    if (!result.error) setAdding(false);
    return result;
  }, {});

  return (
    <>
      <ul aria-label="Miembros" className="rounded-card border border-border bg-surface">
        {members.map((m) => {
          const me = m.userId === myId;
          return (
            <li key={m.memberId} className="border-divider not-first:border-t">
              {me ? (
                <div className="flex items-center gap-3 px-3.5 py-3">
                  <RowContent m={m} me />
                </div>
              ) : (
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => setOpen(m)}
                  className={`flex w-full items-center gap-3 rounded-card px-3.5 py-3 text-left hover:bg-primary-tint-soft ${focusRing}`}
                >
                  <RowContent m={m} me={false} />
                  <ChevronRight aria-hidden size={16} className="-mr-1 text-ink-2" />
                </button>
              )}
            </li>
          );
        })}
        <li className="border-t border-divider">
          {adding ? (
            <form action={add} className="flex flex-col gap-2 px-3.5 py-3">
              <div className="flex gap-2">
                <input
                  name="name"
                  required
                  maxLength={40}
                  autoFocus
                  aria-label="Nombre del participante"
                  placeholder="Nombre"
                  className={`${inputClass} h-11 flex-1`}
                />
                <button type="submit" disabled={saving} className={`${primaryButtonBase} h-11 text-sm`}>
                  {saving ? "Añadiendo…" : "Añadir"}
                </button>
              </div>
              {state.error ? (
                <p role="alert" className="text-sm font-medium text-danger">
                  {state.error}
                </p>
              ) : null}
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className={`flex min-h-14 w-full items-center gap-3 rounded-card px-3.5 text-left text-[15px] font-semibold text-primary hover:bg-primary-tint-soft ${focusRing}`}
            >
              <span className="grid size-10 place-items-center rounded-full bg-primary-tint">
                <Plus aria-hidden size={20} strokeWidth={2} />
              </span>
              Añadir participante
            </button>
          )}
        </li>
      </ul>
      {open ? <MemberSheet member={open} iAmAdmin={iAmAdmin} onClose={() => setOpen(null)} /> : null}
    </>
  );
}
