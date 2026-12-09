"use client";

import { useState, useTransition } from "react";
import { Lock, Trash2, X } from "lucide-react";
import { deleteReward, saveReward } from "@/app/actions/rewards";
import { ColorGrid } from "@/components/board/CategorySheet";
import { PointsPill } from "@/components/Points";
import { Sheet } from "@/components/Sheet";
import { focusRing, inputClass, primaryButtonBase, sheetLabelClass } from "@/components/ui";
import type { CategoryColor } from "@/lib/colors";
import type { Member } from "@/lib/groups";
import { COST_STEP, MAX_COST, MIN_COST, priceEquivalence, type Reward } from "@/lib/rewards";
import { useGroupId } from "@/lib/use-group";

const SCALE = [5, 25, 50, 75, 100];

/**
 * «Proponer premio» / «Editar premio». Anyone proposes; the price (slider) only
 * changes for whoever proposed it or an admin, and deleting likewise.
 */
export function RewardSheet({
  reward,
  members,
  me,
  isAdmin,
  groupWeekly,
  onClose,
}: {
  reward: Reward | null;
  members: Member[];
  me: string;
  isAdmin: boolean;
  groupWeekly: number | null;
  onClose: () => void;
}) {
  const groupId = useGroupId();
  const [title, setTitle] = useState(reward?.title ?? "");
  const [cost, setCost] = useState(reward?.cost ?? 15);
  const [onlyFor, setOnlyFor] = useState<string | null>(reward?.onlyFor ?? null);
  const [repeatable, setRepeatable] = useState(reward?.repeatable ?? true);
  const [color, setColor] = useState<CategoryColor>(reward?.color ?? "amber");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const mine = !reward || reward.createdBy === me || isAdmin;

  function save() {
    setError(null);
    start(async () => {
      const result = await saveReward(groupId, { id: reward?.id, title, cost, onlyFor, repeatable, color }).catch(() => ({
        error: "No se ha podido guardar el premio. Vuelve a probar.",
      }));
      if (result.error) setError(result.error);
      else onClose();
    });
  }

  function remove() {
    if (!reward) return;
    if (!confirmDelete) return setConfirmDelete(true);
    setError(null);
    start(async () => {
      const result = await deleteReward(reward.id).catch(() => ({ error: "No se ha podido borrar. Vuelve a probar." }));
      if (result.error) setError(result.error);
      else onClose();
    });
  }

  const chip = (on: boolean) =>
    `inline-flex h-11 items-center rounded-full border px-4 text-sm font-semibold ${
      on ? "border-primary bg-primary text-white" : "border-border bg-surface text-ink"
    } ${focusRing}`;

  return (
    <Sheet
      title={reward ? "Editar premio" : "Proponer premio"}
      onClose={onClose}
      action={
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className={`grid size-11 place-items-center rounded-full bg-segment text-ink ${focusRing}`}
        >
          <X aria-hidden size={20} strokeWidth={2} />
        </button>
      }
      footer={
        <>
          {reward && mine ? (
            <button
              type="button"
              onClick={remove}
              disabled={pending}
              aria-label={confirmDelete ? undefined : "Borrar premio"}
              className={`inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl border border-danger/40 px-4 text-[15px] font-semibold text-danger ${focusRing}`}
            >
              <Trash2 aria-hidden size={18} />
              {confirmDelete ? "¿Seguro? Borrar" : null}
            </button>
          ) : null}
          <button
            type="button"
            onClick={save}
            disabled={pending || !title.trim()}
            className={`${primaryButtonBase} h-12 flex-1 text-[15px]`}
          >
            {pending ? "Guardando…" : reward ? "Guardar" : "Proponer"}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-5 pb-2">
        <label className="flex flex-col gap-2">
          <span className={sheetLabelClass}>QUÉ ES</span>
          <input
            value={title}
            maxLength={60}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Elijo la peli del viernes"
            className={`${inputClass} bg-bg`}
          />
        </label>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <label htmlFor="reward-cost" className={sheetLabelClass}>
              PRECIO
            </label>
            <span aria-hidden>
              <PointsPill points={cost} size="md" />
            </span>
          </div>
          <input
            id="reward-cost"
            type="range"
            min={MIN_COST}
            max={MAX_COST}
            step={COST_STEP}
            value={cost}
            disabled={!mine}
            aria-valuetext={`${cost} puntos`}
            aria-describedby="reward-cost-help"
            onChange={(e) => setCost(Number(e.target.value))}
            className={`h-11 w-full accent-primary disabled:opacity-50 ${focusRing}`}
          />
          <div aria-hidden className="flex justify-between text-[11px] text-ink-2">
            {SCALE.map((n) => (
              <span key={n}>{n}</span>
            ))}
          </div>
          <div id="reward-cost-help" className="flex flex-col gap-1">
            <p className="text-[13px] text-ink">{priceEquivalence(cost, groupWeekly)}</p>
            {mine ? (
              reward ? (
                <p className="text-xs text-ink-2">Si cambias el precio, se avisa a todo el grupo.</p>
              ) : null
            ) : (
              <p className="flex items-center gap-1.5 text-xs text-ink-2">
                <Lock aria-hidden size={13} />
                Solo quien lo propuso o un admin cambia el precio.
              </p>
            )}
          </div>
        </div>

        <div role="group" aria-labelledby="reward-for" className="flex flex-col gap-2">
          <span id="reward-for" className={sheetLabelClass}>
            PARA QUIÉN
          </span>
          <div className="flex flex-wrap gap-2">
            <button type="button" aria-pressed={onlyFor === null} onClick={() => setOnlyFor(null)} className={chip(onlyFor === null)}>
              Todos
            </button>
            {members.map((m) => (
              <button
                key={m.userId}
                type="button"
                aria-pressed={onlyFor === m.userId}
                onClick={() => setOnlyFor(m.userId)}
                className={chip(onlyFor === m.userId)}
              >
                {m.displayName}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={repeatable}
          aria-describedby="reward-repeat-desc"
          onClick={() => setRepeatable(!repeatable)}
          className={`flex min-h-12 w-full items-center gap-3 rounded-xl text-left ${focusRing}`}
        >
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-[15px] font-medium text-ink">Se puede canjear varias veces</span>
            <span id="reward-repeat-desc" className="text-xs text-ink-2">
              Si no, desaparece al canjearlo
            </span>
          </span>
          <span aria-hidden className={`relative h-[30px] w-[52px] shrink-0 rounded-full transition-colors ${repeatable ? "bg-primary" : "bg-border"}`}>
            <span
              className={`absolute top-[3px] size-6 rounded-full bg-surface shadow transition-[left] ${repeatable ? "left-[25px]" : "left-[3px]"}`}
            />
          </span>
        </button>

        <div className="flex flex-col gap-2">
          <span className={sheetLabelClass}>COLOR</span>
          <ColorGrid label="Color del premio" value={color} onPick={setColor} />
        </div>

        {error ? (
          <p role="alert" className="text-sm font-medium text-danger">
            {error}
          </p>
        ) : null}
      </div>
    </Sheet>
  );
}
