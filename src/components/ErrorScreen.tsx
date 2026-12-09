"use client";

import { useEffect } from "react";
import { unstable_isUnrecognizedActionError } from "next/navigation";
import { BrandPage } from "./BrandPage";
import { primaryButtonClass, secondaryButtonClass } from "./ui";

/**
 * What error.tsx and global-error.tsx show. The usual case: the screen was
 * opened before a new version went live, so its buttons point at actions the
 * server no longer has. Only a reload fixes that.
 */
export function ErrorScreen({ error, retry }: { error: unknown; retry: () => void }) {
  const outdated = unstable_isUnrecognizedActionError(error);

  useEffect(() => {
    console.error(error);
  }, [error]);

  if (outdated) {
    return (
      <BrandPage title="Hay una versión nueva" subtitle="WeDo se ha actualizado mientras tenías esta pantalla abierta.">
        <p className="mb-6 text-[15px] text-ink-2">Recarga y vuelve a hacer lo último: no se ha guardado.</p>
        <button type="button" onClick={() => window.location.reload()} className={primaryButtonClass}>
          Recargar
        </button>
      </BrandPage>
    );
  }

  return (
    <BrandPage title="Algo ha fallado" subtitle="Puede ser la conexión. Vuelve a probar en un momento.">
      <div className="flex flex-col gap-3">
        <button type="button" onClick={() => retry()} className={primaryButtonClass}>
          Reintentar
        </button>
        {/* A full load on purpose: after an error, start the app afresh (last group or the list). */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className={secondaryButtonClass}>
          Ir al inicio
        </a>
      </div>
    </BrandPage>
  );
}
