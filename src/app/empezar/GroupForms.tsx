"use client";

import { useActionState } from "react";
import { createGroup, joinGroup, type GroupFormState } from "@/app/actions/groups";
import { inputClass, labelClass, primaryButtonClass } from "@/components/ui";

function NameField({ defaultName }: { defaultName: string }) {
  return (
    <label className="flex flex-col gap-2">
      <span className={labelClass}>Tu nombre en el grupo</span>
      <input
        name="displayName"
        required
        maxLength={40}
        autoComplete="given-name"
        defaultValue={defaultName}
        placeholder="Patricia"
        className={inputClass}
      />
    </label>
  );
}

function ErrorText({ state }: { state: GroupFormState }) {
  return state.error ? (
    <p role="alert" className="text-sm font-medium text-danger">
      {state.error}
    </p>
  ) : null;
}

export function CreateGroupForm({ defaultName }: { defaultName: string }) {
  const [state, action, pending] = useActionState(createGroup, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-2">
        <span className={labelClass}>Nombre del grupo</span>
        <input name="name" required maxLength={60} placeholder="Casa, Familia, Viaje a Lisboa…" className={inputClass} />
      </label>
      <NameField defaultName={defaultName} />
      <ErrorText state={state} />
      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "Creando…" : "Crear grupo"}
      </button>
    </form>
  );
}

export function JoinGroupForm({ defaultName, defaultCode }: { defaultName: string; defaultCode: string }) {
  const [state, action, pending] = useActionState(joinGroup, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-2">
        <span className={labelClass}>Código del grupo</span>
        <input
          name="code"
          required
          defaultValue={defaultCode}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          placeholder="CASA-4KQ7"
          className={`${inputClass} font-semibold tracking-[2px] uppercase`}
        />
      </label>
      <NameField defaultName={defaultName} />
      <ErrorText state={state} />
      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "Uniéndote…" : "Unirme"}
      </button>
    </form>
  );
}
