"use client";

import { useEffect, useState, useTransition } from "react";
import { MonitorSmartphone } from "lucide-react";
import { createDeviceLink, type DeviceLink } from "@/app/actions/groups";
import { QrImage, shareLink } from "@/components/ShareGroup";
import { primaryButtonBase, secondaryButtonClass, textButtonClass } from "@/components/ui";

function minutesLeft(expiresAt: string, now: number) {
  return Math.max(0, Math.ceil((Date.parse(expiresAt) - now) / 60_000));
}

/**
 * Ajustes › «Abrir en otro dispositivo»: a QR, link and code (one use, 10
 * minutes) to use this same account on another phone or computer.
 */
export function DeviceLinkCard() {
  const [link, setLink] = useState<DeviceLink | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // Set when a code is made (not on render: the page is prerendered).
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (!link) return;
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, [link]);

  function create() {
    setError(null);
    start(async () => {
      try {
        setLink(await createDeviceLink());
        setNow(Date.now());
      } catch {
        setError("No hemos podido crear el código. Vuelve a probar.");
      }
    });
  }

  const left = link ? minutesLeft(link.expiresAt, now) : 0;

  return (
    <div className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4">
      <div className="flex items-start gap-3">
        <MonitorSmartphone aria-hidden size={22} className="mt-0.5 shrink-0 text-primary" />
        <div className="flex flex-col gap-0.5">
          <p className="text-[15px] font-semibold text-ink">Abrir en otro dispositivo</p>
          <p className="text-[13px] text-ink-2">
            Usa tu misma cuenta, con todos tus grupos, en otro móvil u ordenador.
          </p>
        </div>
      </div>

      {link && left > 0 ? (
        <>
          <QrImage svg={link.qr} label="Código QR para abrir tu cuenta en otro dispositivo" size={180} />
          <p className="text-center text-[13px] text-ink-2">Escanéalo con el otro dispositivo o escribe este código:</p>
          <p className="text-center text-2xl font-bold tracking-[4px]" aria-label={`Código: ${link.code.split("").join(" ")}`}>
            {link.code}
          </p>
          <p aria-live="polite" className="text-center text-xs text-ink-2">
            Sirve una vez y caduca en {left} {left === 1 ? "minuto" : "minutos"}. No lo compartas con nadie.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => shareLink("WeDo", "Abre mi cuenta de WeDo:", link.url)}
              className={`${secondaryButtonClass} flex-1 text-sm`}
            >
              Enviarme el enlace
            </button>
            <button type="button" onClick={create} disabled={pending} className={`${textButtonClass}`}>
              Otro código
            </button>
          </div>
        </>
      ) : (
        <button type="button" onClick={create} disabled={pending} className={`${primaryButtonBase} h-11 self-start text-sm`}>
          {pending ? "Creando…" : link ? "El código caducó: crear otro" : "Crear código"}
        </button>
      )}
      {error ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
