"use server";

import { z } from "zod";
import { CATEGORY_COLORS } from "@/lib/colors";
import { getActiveGroup } from "@/lib/groups";
import { pbId } from "@/lib/pb/ids";
import { createClient } from "@/lib/pb/server";
import { getUser } from "@/lib/auth";
import { COST_STEP, MAX_COST, MIN_COST } from "@/lib/rewards";
import { refreshAllScreens } from "@/lib/revalidate";

export type RewardResult = { error?: string; balance?: number };

const rewardSchema = z.object({
  id: pbId.optional(),
  title: z.string().trim().min(1, "Escribe qué es el premio.").max(60, "Máximo 60 letras."),
  cost: z
    .number()
    .int()
    .min(MIN_COST)
    .max(MAX_COST)
    .refine((n) => n % COST_STEP === 0, "El precio va de 5 en 5."),
  onlyFor: pbId.nullable(),
  repeatable: z.boolean(),
  color: z.enum(CATEGORY_COLORS),
});

export type RewardInput = z.input<typeof rewardSchema>;

const status = (error: unknown) => (error as { status?: number }).status ?? 0;

/** Proposes a reward (anyone) or edits one. Its price: only its author or an admin (pb_hooks). */
export async function saveReward(groupId: string, input: RewardInput): Promise<RewardResult> {
  const parsed = rewardSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa el premio." };
  const [{ active }, user, pb] = await Promise.all([getActiveGroup(pbId.parse(groupId)), getUser(), createClient()]);
  const r = parsed.data;
  const fields = { title: r.title, cost: r.cost, only_for: r.onlyFor ?? "", repeatable: r.repeatable, color: r.color };
  try {
    if (r.id) await pb.collection("rewards").update(r.id, fields);
    else await pb.collection("rewards").create({ ...fields, group: active.id, created_by: user.id });
  } catch (error) {
    if (status(error) === 403) return { error: "Solo quien lo propuso o un admin cambia el precio." };
    if (status(error) === 400) return { error: "Revisa el premio: el precio va de 5 a 100 y «para quién» es alguien del grupo." };
    return { error: "No se ha podido guardar el premio. Vuelve a probar." };
  }
  refreshAllScreens();
  return {};
}

/** «Confirmar tareas antes de dar puntos»: only admins (pb_hooks). */
export async function setConfirmPoints(groupId: string, on: boolean): Promise<RewardResult> {
  const { active } = await getActiveGroup(pbId.parse(groupId));
  if (active.role !== "admin") return { error: "Solo un admin puede cambiarlo." };
  try {
    await (await createClient()).collection("groups").update(active.id, { confirm_points: Boolean(on) });
  } catch {
    return { error: "No se ha podido cambiar. Vuelve a probar." };
  }
  refreshAllScreens();
  return {};
}

/** Only its author or an admin (pb_hooks). */
export async function deleteReward(rewardId: string): Promise<RewardResult> {
  const id = pbId.safeParse(rewardId);
  if (!id.success) return { error: "Ese premio ya no existe." };
  try {
    await (await createClient()).collection("rewards").delete(id.data);
  } catch (error) {
    if (status(error) === 403) return { error: "Solo quien lo propuso o un admin puede borrarlo." };
    return { error: "No se ha podido borrar. Vuelve a probar." };
  }
  refreshAllScreens();
  return {};
}

/** The routes in pb_hooks, as the signed-in person (who redeems comes from the session). */
async function route<T>(path: string): Promise<T> {
  return (await createClient()).send<T>(path, { method: "POST" });
}

export async function redeemReward(rewardId: string): Promise<RewardResult> {
  const id = pbId.safeParse(rewardId);
  if (!id.success) return { error: "Ese premio ya no existe." };
  let balance: number;
  try {
    ({ balance } = await route<{ balance: number }>(`/api/wedo/rewards/${id.data}/redeem`));
  } catch (error) {
    const s = status(error);
    if (s === 400) return { error: "Te faltan puntos para este premio." };
    if (s === 403) return { error: "Este premio es para otra persona." };
    if (s === 409) return { error: "Este premio ya no está disponible." };
    if (s === 404) return { error: "Ese premio ya no existe." };
    return { error: "No se ha podido canjear. Vuelve a probar." };
  }
  refreshAllScreens();
  return { balance };
}

/** «Entregado» / «Ya se lo he dado»: someone else than whoever redeemed it. */
export async function deliverRedemption(redemptionId: string): Promise<RewardResult> {
  const id = pbId.safeParse(redemptionId);
  if (!id.success) return { error: "Ese canje ya no existe." };
  try {
    await route(`/api/wedo/redemptions/${id.data}/deliver`);
  } catch (error) {
    const s = status(error);
    if (s === 403) return { error: "Tu propio premio te lo tiene que dar otra persona." };
    // Someone else marked it a moment ago: nothing left to do.
    if (s === 409) {
      refreshAllScreens();
      return {};
    }
    return { error: "No se ha podido marcar como entregado. Vuelve a probar." };
  }
  refreshAllScreens();
  return {};
}

/** Cancel my own pending redemption: the points come back. */
export async function cancelRedemption(redemptionId: string): Promise<RewardResult> {
  const id = pbId.safeParse(redemptionId);
  if (!id.success) return { error: "Ese canje ya no existe." };
  try {
    await route(`/api/wedo/redemptions/${id.data}/cancel`);
  } catch (error) {
    if (status(error) === 409) return { error: "Ya te lo han dado: no se puede cancelar." };
    return { error: "No se ha podido cancelar. Vuelve a probar." };
  }
  refreshAllScreens();
  return {};
}
