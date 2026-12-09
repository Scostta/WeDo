"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { Gift } from "lucide-react";
import { redeemReward } from "@/app/actions/rewards";
import { PointsStar } from "@/components/Points";
import { focusRing, primaryButtonBase } from "@/components/ui";
import { CATEGORY_CHIP } from "@/lib/colors";
import type { Reward } from "@/lib/rewards";

/**
 * «¿Canjear este premio?»: a centered dialog with Tienes / Cuesta / Te quedan.
 * Opens when mounted; `onDone` gets the message to show after a redemption.
 */
export function RedeemDialog({
  reward,
  balance,
  onClose,
  onDone,
}: {
  reward: Reward;
  balance: number;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  function redeem() {
    setError(null);
    start(async () => {
      const result = await redeemReward(reward.id).catch(() => ({ error: "No se ha podido canjear. Vuelve a probar." }));
      if (result.error) setError(result.error);
      else {
        onDone(`Canjeado: ${reward.title}. Hemos avisado al grupo.`);
        onClose();
      }
    });
  }

  const stat = "flex flex-1 flex-col items-center gap-0.5 py-2.5";
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="m-auto w-[calc(100%-48px)] max-w-sm rounded-[28px] bg-surface p-0 text-ink outline-none backdrop:bg-scrim"
    >
      <div className="flex flex-col items-center gap-4 p-6 text-center">
        <span aria-hidden className={`grid size-16 place-items-center rounded-2xl ${CATEGORY_CHIP[reward.color]}`}>
          <Gift size={30} strokeWidth={2} />
        </span>
        <div className="flex flex-col gap-1">
          <p className="text-sm font-medium text-ink-2">¿Canjear este premio?</p>
          <h2 id={titleId} className="text-[22px] leading-tight font-bold text-title">
            {reward.title}
          </h2>
        </div>
        <dl className="flex w-full divide-x divide-border rounded-2xl bg-bg">
          <div className={stat}>
            <dt className="text-xs text-ink-2">Tienes</dt>
            <dd className="text-lg font-bold">{balance}</dd>
          </div>
          <div className={stat}>
            <dt className="text-xs text-ink-2">Cuesta</dt>
            <dd className="flex items-center gap-1 text-lg font-bold text-cat-amber-fg">
              <PointsStar size={15} />
              {reward.cost}
            </dd>
          </div>
          <div className={stat}>
            <dt className="text-xs text-ink-2">Te quedan</dt>
            <dd className="text-lg font-bold">{balance - reward.cost}</dd>
          </div>
        </dl>
        <p className="text-sm text-ink-2">
          Avisaremos al grupo para que alguien te lo dé. Cuando lo tengas, se marca como entregado.
        </p>
        {error ? (
          <p role="alert" className="text-sm font-medium text-danger">
            {error}
          </p>
        ) : null}
        <div className="flex w-full gap-3">
          <button
            type="button"
            onClick={onClose}
            className={`h-12 flex-1 rounded-xl border border-border bg-surface text-[15px] font-semibold text-ink ${focusRing}`}
          >
            Ahora no
          </button>
          <button type="button" onClick={redeem} disabled={pending} className={`${primaryButtonBase} h-12 flex-1 text-[15px]`}>
            {pending ? "Canjeando…" : "Canjear"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
