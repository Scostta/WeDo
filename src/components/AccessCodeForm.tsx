"use client";

import { useActionState } from "react";
import { enterWithCode } from "@/app/actions/groups";
import { inputClass, labelClass, primaryButtonClass } from "./ui";

/** «Tengo un código de acceso»: the code made in Ajustes › Abrir en otro dispositivo. */
export function AccessCodeForm({
  code,
  hidden = false,
  label = "Entrar",
  next,
}: {
  code?: string;
  hidden?: boolean;
  label?: string;
  /** Where to go after entering (only the OAuth consent page is honoured). */
  next?: string;
}) {
  const [state, action, pending] = useActionState(enterWithCode, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      {next ? <input type="hidden" name="next" value={next} /> : null}
      {hidden ? (
        <input type="hidden" name="code" value={code} />
      ) : (
        <label className="flex flex-col gap-2">
          <span className={labelClass}>Código de acceso</span>
          <input
            name="code"
            required
            defaultValue={code}
            autoCapitalize="characters"
            autoComplete="one-time-code"
            spellCheck={false}
            placeholder="K7QM-3XPA"
            className={`${inputClass} font-semibold tracking-[2px] uppercase`}
          />
        </label>
      )}
      {state.error ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {state.error}
        </p>
      ) : null}
      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "Entrando…" : label}
      </button>
    </form>
  );
}
