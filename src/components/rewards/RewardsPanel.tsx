"use client";

import { useState, useTransition } from "react";
import { Gift, Pencil, Plus } from "lucide-react";
import { cancelRedemption, deliverRedemption, setConfirmPoints } from "@/app/actions/rewards";
import { Avatar } from "@/components/Avatar";
import { PointsPill, PointsStar } from "@/components/Points";
import { Toast, useFlash } from "@/components/Toast";
import { focusRing, primaryButtonBase, secondaryButtonClass, sheetLabelClass, textButtonBase } from "@/components/ui";
import { CATEGORY_CHIP } from "@/lib/colors";
import { formatWhen } from "@/lib/dates";
import type { Member } from "@/lib/groups";
import { pointsLabel } from "@/lib/points";
import { useRealtimeRefresh } from "@/lib/realtime";
import type { RewardsData } from "@/lib/rewards-server";
import { isForMe, progress, rewardMeta, type Reward } from "@/lib/rewards";
import { RedeemDialog } from "./RedeemDialog";
import { RewardSheet } from "./RewardSheet";

const card = "rounded-card border border-border bg-surface";

/**
 * Grupo › Premios: my points, what's waiting to be given, the group's rewards
 * and «Proponer premio». Only my own points are shown: no ranking.
 */
export function RewardsPanel({ data, members, groupId }: { data: RewardsData; members: Member[]; groupId: string }) {
  const [editing, setEditing] = useState<Reward | "new" | null>(null);
  const [redeeming, setRedeeming] = useState<Reward | null>(null);
  const [message, setMessage] = useFlash(3000);
  const [error, setError] = useFlash();
  const [pending, start] = useTransition();
  const name = (userId: string) => members.find((m) => m.userId === userId)?.displayName ?? "Alguien";
  const photo = (userId: string) => members.find((m) => m.userId === userId)?.photo ?? null;
  const now = new Date();

  useRealtimeRefresh(`rewards:${groupId}`, [
    { collection: "rewards", filter: `group = "${groupId}"` },
    { collection: "reward_redemptions", filter: `group = "${groupId}"` },
    { collection: "point_events", filter: `group = "${groupId}" && user = "${data.me}"` },
  ]);

  function act(action: () => Promise<{ error?: string }>) {
    start(async () => {
      const result = await action().catch(() => ({ error: "No se ha podido. Vuelve a probar." }));
      if (result.error) setError(result.error);
    });
  }

  return (
    <>
      <section aria-label="Tus puntos" className="flex items-center gap-3.5 rounded-card bg-cat-amber-bg p-4">
        <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full bg-surface">
          <PointsStar size={24} />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="text-[22px] leading-tight font-bold text-cat-amber-fg">{pointsLabel(data.balance)}</p>
          <p className="text-xs text-cat-amber-fg">
            Los ganas al completar tus tareas
            {data.weekPoints ? ` · ${data.weekPoints > 0 ? "+" : ""}${data.weekPoints} esta semana` : ""}
          </p>
        </div>
      </section>

      {data.pending.length ? (
        <section aria-labelledby="to-deliver" className="flex flex-col gap-2">
          <h2 id="to-deliver" className={`${sheetLabelClass} px-1`}>
            POR ENTREGAR
          </h2>
          <ul className={card}>
            {data.pending.map((r) => {
              const mine = r.userId === data.me;
              return (
                <li key={r.id} className="flex items-center gap-3 border-divider px-3.5 py-3 not-first:border-t">
                  <Avatar name={name(r.userId)} photo={photo(r.userId)} size={36} />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <p className="text-sm leading-snug text-ink">
                      <strong className="font-semibold">{mine ? "Tú" : name(r.userId)}</strong> {mine ? "canjeaste" : "canjeó"}{" "}
                      <strong className="font-semibold">{r.title}</strong>
                    </p>
                    <p className="text-xs text-ink-2">
                      {mine ? "Esperando a que te lo den · " : ""}
                      {formatWhen(r.createdAt, false, now)}
                    </p>
                  </div>
                  {mine ? (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => act(() => cancelRedemption(r.id))}
                      aria-label={`Cancelar el canje de «${r.title}»`}
                      className={`${textButtonBase} px-2 text-sm`}
                    >
                      Cancelar
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => act(() => deliverRedemption(r.id))}
                      aria-label={`Entregado: ${r.title} a ${name(r.userId)}`}
                      className={`${primaryButtonBase} h-11 shrink-0 text-sm`}
                    >
                      Entregado
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="rewards-title" className="flex flex-col gap-2">
        <h2 id="rewards-title" className={`${sheetLabelClass} px-1`}>
          PREMIOS DEL GRUPO
        </h2>
        {data.rewards.length ? (
          <ul aria-label="Premios" className="flex flex-col gap-3">
            {data.rewards.map((r) => {
              const forMe = isForMe(r, data.me);
              const p = progress(data.balance, r.cost);
              return (
                <li key={r.id} className={`${card} flex flex-col gap-3 p-3.5`}>
                  <div className="flex items-start gap-3">
                    <span aria-hidden className={`grid size-11 shrink-0 place-items-center rounded-xl ${CATEGORY_CHIP[r.color]}`}>
                      <Gift size={20} strokeWidth={2} />
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <h3 className="text-[15px] leading-snug font-semibold text-ink">{r.title}</h3>
                      <p className="text-xs text-ink-2">{rewardMeta(r, name)}</p>
                    </div>
                    <PointsPill points={r.cost} />
                    <button
                      type="button"
                      onClick={() => setEditing(r)}
                      aria-label={`Editar «${r.title}»`}
                      className={`-my-2 -mr-2 grid size-11 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-segment ${focusRing}`}
                    >
                      <Pencil aria-hidden size={16} />
                    </button>
                  </div>
                  {forMe ? (
                    <div className="flex items-center gap-3">
                      <div className="flex flex-1 flex-col gap-1.5">
                        <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-segment">
                          <div
                            className={`h-full rounded-full ${p.canRedeem ? "bg-cat-teal-dot" : "bg-cat-amber-dot"}`}
                            style={{ width: `${Math.round(p.ratio * 100)}%` }}
                          />
                        </div>
                        <p className={`text-xs font-medium ${p.canRedeem ? "text-cat-teal-fg" : "text-ink-2"}`}>{p.label}</p>
                      </div>
                      {p.canRedeem ? (
                        <button
                          type="button"
                          onClick={() => setRedeeming(r)}
                          aria-label={`Canjear «${r.title}»`}
                          className={`${primaryButtonBase} h-11 shrink-0 text-sm`}
                        >
                          Canjear
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className={`${card} p-4 text-sm text-ink-2`}>Aún no hay premios. Propón el primero: algo que os apetezca a todos.</p>
        )}
        <button type="button" onClick={() => setEditing("new")} className={`${secondaryButtonClass} gap-2`}>
          <Plus aria-hidden size={18} />
          Proponer premio
        </button>
      </section>

      <section aria-label="Confirmación de tareas" className={`${card} px-3.5 py-1`}>
        <button
          type="button"
          role="switch"
          aria-checked={data.confirmPoints}
          aria-describedby="confirm-points-desc"
          disabled={!data.isAdmin || pending}
          onClick={() => act(() => setConfirmPoints(groupId, !data.confirmPoints))}
          className={`flex min-h-16 w-full items-center gap-3 rounded-xl py-2 text-left disabled:cursor-not-allowed ${focusRing}`}
        >
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-[15px] leading-snug font-medium text-ink">Confirmar tareas antes de dar puntos</span>
            <span id="confirm-points-desc" className="text-xs text-ink-2">
              Los puntos de una tarea se suman cuando otra persona confirma que está hecha.
              {data.isAdmin ? "" : " Solo un admin puede cambiarlo."}
            </span>
          </span>
          <span
            aria-hidden
            className={`relative h-[30px] w-[52px] shrink-0 rounded-full transition-colors ${data.confirmPoints ? "bg-primary" : "bg-border"} ${data.isAdmin ? "" : "opacity-60"}`}
          >
            <span
              className={`absolute top-[3px] size-6 rounded-full bg-surface shadow transition-[left] ${data.confirmPoints ? "left-[25px]" : "left-[3px]"}`}
            />
          </span>
        </button>
      </section>

      {editing ? (
        <RewardSheet
          reward={editing === "new" ? null : editing}
          members={members}
          me={data.me}
          isAdmin={data.isAdmin}
          groupWeekly={data.groupWeekly}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {redeeming ? (
        <RedeemDialog reward={redeeming} balance={data.balance} onClose={() => setRedeeming(null)} onDone={setMessage} />
      ) : null}
      <Toast message={message} icon={<PointsStar size={16} />} />
      <Toast message={error} />
    </>
  );
}
