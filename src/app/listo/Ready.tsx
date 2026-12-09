"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Share, SquarePlus } from "lucide-react";
import { createDeviceLink, type DeviceLink } from "@/app/actions/groups";
import { detectPushSupport } from "@/components/settings/PushCard";
import { primaryButtonClass, textButtonClass } from "@/components/ui";
import { replaceWithGroups } from "@/lib/history";

const noop = () => () => {};
const iosInSafari = () => detectPushSupport() === "ios-install";

/**
 * Right after joining or creating a group. On an iPhone in Safari, the
 * installed app won't share this session (iOS keeps them apart): show how to
 * install it and a code to type in it. Anywhere else, straight to the tasks.
 */
export function Ready({ next }: { next: string }) {
  const router = useRouter();
  const ios = useSyncExternalStore<boolean | null>(noop, iosInSafari, () => null);
  const [link, setLink] = useState<DeviceLink | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (ios === false) {
      // Behind the group: the list of groups (not this page, nor the join link).
      replaceWithGroups();
      router.push(next);
    }
    if (ios) createDeviceLink().then(setLink, () => setFailed(true));
  }, [ios, router, next]);

  if (!ios) return <div className="h-72" aria-busy />;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h1 className="text-[26px] leading-tight font-bold tracking-[-0.3px] text-title">¡Ya estás dentro!</h1>
        <p className="text-[15px] text-ink-2">Instala WeDo en tu iPhone para tenerlo a mano y recibir avisos.</p>
      </div>
      <ol className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4 text-[15px] text-ink">
        <li className="flex items-center gap-3">
          <Share aria-hidden size={20} className="shrink-0 text-primary" />
          1. Toca Compartir, abajo en Safari.
        </li>
        <li className="flex items-center gap-3">
          <SquarePlus aria-hidden size={20} className="shrink-0 text-primary" />
          2. Elige «Añadir a pantalla de inicio».
        </li>
        <li className="flex items-start gap-3">
          <KeyRound aria-hidden size={20} className="mt-0.5 shrink-0 text-primary" />
          <span>
            3. Abre WeDo desde el icono, toca «Ya uso WeDo en otro dispositivo» y escribe este código:
          </span>
        </li>
        <li className="text-center">
          {link ? (
            <span className="inline-block rounded-xl bg-bg px-4 py-2 text-2xl font-bold tracking-[4px]">{link.code}</span>
          ) : failed ? (
            <span className="text-sm text-danger">No hemos podido crear el código. Créalo luego en Ajustes.</span>
          ) : (
            <span className="text-sm text-ink-2">Creando código…</span>
          )}
        </li>
        <li className="text-center text-[13px] text-ink-2">Vale 10 minutos. Si caduca, créalo otra vez en Ajustes.</li>
      </ol>
      <a href={next} className={primaryButtonClass}>
        Seguir en Safari
      </a>
      <button
        type="button"
        onClick={() => createDeviceLink().then(setLink, () => setFailed(true))}
        className={textButtonClass}
      >
        Crear otro código
      </button>
    </div>
  );
}
