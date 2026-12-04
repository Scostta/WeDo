"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { inputBase, inputClass, labelClass, primaryButtonClass, textButtonClass } from "@/components/ui";
import { sendCode, verifyCode, type LoginState } from "./actions";

export function LoginForm() {
  const params = useSearchParams();
  const next = params.get("next") ?? "/tareas";
  const linkFailed = params.get("error") === "enlace";

  const [sent, send, sending] = useActionState(sendCode, { step: "email" } satisfies LoginState);
  const [checked, verify, verifying] = useActionState(verifyCode, { step: "code" } satisfies LoginState);

  if (sent.step === "email") {
    return (
      <form action={send} className="flex flex-col gap-4">
        <input type="hidden" name="next" value={next} />
        <label className="flex flex-col gap-2">
          <span className={labelClass}>Tu correo</span>
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            inputMode="email"
            defaultValue={sent.email}
            placeholder="nombre@correo.com"
            className={inputClass}
          />
        </label>
        {sent.error || linkFailed ? (
          <p role="alert" className="text-sm font-medium text-danger">
            {sent.error ?? "El enlace no vale o ha caducado. Pide uno nuevo."}
          </p>
        ) : null}
        <button type="submit" disabled={sending} className={primaryButtonClass}>
          {sending ? "Enviando…" : "Enviarme el enlace"}
        </button>
      </form>
    );
  }

  return (
    <form action={verify} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      <input type="hidden" name="email" value={sent.email} />
      <input type="hidden" name="otpId" value={sent.otpId} />
      <p className="text-[15px] text-ink">
        Te hemos enviado un correo a <strong className="font-semibold">{sent.email}</strong>. Abre el enlace o
        escribe aquí el código de 6 números.
      </p>
      <label className="flex flex-col gap-2">
        <span className={labelClass}>Código</span>
        <input
          name="token"
          required
          autoComplete="one-time-code"
          inputMode="numeric"
          pattern="[0-9 ]{6,7}"
          maxLength={7}
          placeholder="123456"
          className={`${inputBase} h-12 bg-surface text-center text-xl font-semibold tracking-[6px]`}
        />
      </label>
      {checked.error ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {checked.error}
        </p>
      ) : null}
      <button type="submit" disabled={verifying} className={primaryButtonClass}>
        {verifying ? "Entrando…" : "Entrar"}
      </button>
      <button type="button" onClick={() => window.location.reload()} className={textButtonClass}>
        Usar otro correo
      </button>
    </form>
  );
}
