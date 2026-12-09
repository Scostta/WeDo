"use client";

import { useActionState, useState } from "react";
import { ChevronRight } from "lucide-react";
import { joinAsNew, takeParticipant, type FormState } from "@/app/actions/groups";
import { Avatar } from "@/components/Avatar";
import { focusRing, inputClass, labelClass, primaryButtonClass, textButtonClass } from "@/components/ui";

export type Choice = { id: string; name: string; joined: boolean };

function ErrorText({ state }: { state: FormState }) {
  return state.error ? (
    <p role="alert" className="text-sm font-medium text-danger">
      {state.error}
    </p>
  ) : null;
}

/** «¿Quién eres?»: free participants to pick, the ones already in greyed out, or a new name. */
export function JoinChoices({ code, choices }: { code: string; choices: Choice[] }) {
  const [taken, take, taking] = useActionState(takeParticipant, {});
  const [added, add, adding] = useActionState(joinAsNew, {});
  const free = choices.filter((c) => !c.joined);
  const [newName, setNewName] = useState(free.length === 0);

  return (
    <div className="flex flex-col gap-5">
      {choices.length > 0 ? (
        <form action={take} className="flex flex-col gap-3">
          <input type="hidden" name="code" value={code} />
          <ul aria-label="Participantes" className="rounded-card border border-border bg-surface">
            {choices.map((c) => (
              <li key={c.id} className="border-divider not-first:border-t">
                {c.joined ? (
                  <div className="flex min-h-14 items-center gap-3 px-3.5 py-2 text-ink-2">
                    <Avatar name={c.name} />
                    <span className="flex-1 truncate text-[15px] font-medium">{c.name}</span>
                    <span className="text-xs">Ya está dentro</span>
                  </div>
                ) : (
                  <button
                    type="submit"
                    name="member"
                    value={c.id}
                    disabled={taking}
                    className={`flex min-h-14 w-full items-center gap-3 rounded-card px-3.5 py-2 text-left hover:bg-primary-tint-soft disabled:opacity-60 ${focusRing}`}
                  >
                    <Avatar name={c.name} />
                    <span className="flex-1 truncate text-[15px] font-semibold text-ink">Soy {c.name}</span>
                    <ChevronRight aria-hidden size={18} className="text-ink-2" />
                  </button>
                )}
              </li>
            ))}
          </ul>
          <ErrorText state={taken} />
        </form>
      ) : null}

      {newName ? (
        <form action={add} className="flex flex-col gap-3">
          <input type="hidden" name="code" value={code} />
          <label className="flex flex-col gap-2">
            <span className={labelClass}>{free.length > 0 ? "No estoy en la lista. Me llamo…" : "Tu nombre"}</span>
            <input
              name="name"
              required
              maxLength={40}
              autoComplete="given-name"
              autoFocus={free.length > 0}
              placeholder="Lucía"
              className={inputClass}
            />
          </label>
          <ErrorText state={added} />
          <button type="submit" disabled={adding} className={primaryButtonClass}>
            {adding ? "Entrando…" : "Entrar en el grupo"}
          </button>
        </form>
      ) : (
        <button type="button" onClick={() => setNewName(true)} className={textButtonClass}>
          No estoy en la lista
        </button>
      )}
    </div>
  );
}
