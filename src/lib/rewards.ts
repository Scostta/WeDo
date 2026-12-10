import type { CategoryColor } from "@/lib/colors";
import { fromLocalInputs } from "@/lib/dates";
import { shiftDays } from "@/lib/timeline";

/** A reward of the group's catalogue, as the screens use it. */
export type Reward = {
  id: string;
  title: string;
  /** 5–100, in steps of 5. */
  cost: number;
  /** null: for everyone. */
  onlyFor: string | null;
  repeatable: boolean;
  color: CategoryColor;
  createdBy: string;
};

export const MIN_COST = 5;
export const MAX_COST = 100;
export const COST_STEP = 5;

/** Can `me` redeem it (for everyone, or for me)? */
export function isForMe(reward: Pick<Reward, "onlyFor">, me: string): boolean {
  return !reward.onlyFor || reward.onlyFor === me;
}

/** How close I am to a reward: the bar, and «Te faltan N» / «Ya lo puedes canjear». */
export function progress(balance: number, cost: number): { ratio: number; missing: number; canRedeem: boolean; label: string } {
  const missing = Math.max(0, cost - balance);
  return {
    ratio: cost > 0 ? Math.min(1, Math.max(0, balance) / cost) : 1,
    missing,
    canRedeem: missing === 0,
    label: missing === 0 ? "Ya lo puedes canjear" : `Te faltan ${missing}`,
  };
}

/** The cheapest reward I can't reach yet (for everyone or for me): what to aim for. Null if none. */
export function nearestReward<R extends Pick<Reward, "cost" | "onlyFor">>(rewards: R[], balance: number, me: string): R | null {
  return (
    rewards
      .filter((r) => isForMe(r, me) && r.cost > balance)
      .sort((a, b) => a.cost - b.cost)[0] ?? null
  );
}

/** Only points from tasks count as «earned» (not redeeming, cancelling or adjustments). */
const TASK_REASONS = new Set(["task_done", "task_undone"]);

type WeekEvent = { delta: number; reason: string; created: string };

/** The week starting on `monday` (Europe/Madrid), as [from, to) in ms. */
function weekBounds(monday: string): [number, number] {
  return [Date.parse(fromLocalInputs(monday, null)), Date.parse(fromLocalInputs(shiftDays(monday, 7), null))];
}

/**
 * Points earned from tasks in the week starting on `monday` (Europe/Madrid).
 * Never below 0: undoing in this week a task done the week before doesn't
 * make it «-3 puntos».
 */
export function weekPoints(events: WeekEvent[], monday: string): number {
  const [from, to] = weekBounds(monday);
  const total = events
    .filter((e) => TASK_REASONS.has(e.reason))
    .filter((e) => {
      const at = Date.parse(e.created);
      return at >= from && at < to;
    })
    .reduce((sum, e) => sum + e.delta, 0);
  return Math.max(0, total);
}

/** Resumen › «Por persona»: each person's points of that week (as weekPoints; 0 without events). */
export function weekPointsByPerson(events: (WeekEvent & { user: string })[], monday: string): Map<string, number> {
  const byUser = new Map<string, WeekEvent[]>();
  for (const e of events) byUser.set(e.user, [...(byUser.get(e.user) ?? []), e]);
  return new Map([...byUser].map(([user, list]) => [user, weekPoints(list, monday)]));
}

/** Filter for the task point events of the week starting on `monday` (PocketBase `created` bounds). */
export function weekEventsRange(monday: string): { from: Date; to: Date } {
  const [from, to] = weekBounds(monday);
  return { from: new Date(from), to: new Date(to) };
}

/** Points per person and week in the group (from the last 4 weeks of task points). Null without data. */
export function groupWeeklyAverage(taskPointsLast4Weeks: number, people: number): number | null {
  if (people <= 0 || taskPointsLast4Weeks <= 0) return null;
  return taskPointsLast4Weeks / people / 4;
}

/**
 * What a price means: «≈ 5 tareas grandes · unas 2 semanas al ritmo del grupo
 * (15 puntos/semana de media)». Big tasks are worth 3. Without the group's
 * pace yet, only the tasks.
 */
export function priceEquivalence(cost: number, weekly: number | null): string {
  const big = Math.max(1, Math.round(cost / 3));
  const tasks = `≈ ${big} ${big === 1 ? "tarea grande" : "tareas grandes"}`;
  if (!weekly || weekly <= 0) return tasks;
  const weeks = Math.round(cost / weekly);
  const pace = weeks <= 1 ? "una semana" : `unas ${weeks} semanas`;
  const average = Math.max(1, Math.round(weekly));
  return `${tasks} · ${pace} al ritmo del grupo (${average} ${average === 1 ? "punto" : "puntos"}/semana de media)`;
}

/** «Para todos» / «Solo para Lucía» · «se puede repetir» / «de una vez». */
export function rewardMeta(reward: Pick<Reward, "onlyFor" | "repeatable">, name: (userId: string) => string): string {
  const who = reward.onlyFor ? `Solo para ${name(reward.onlyFor)}` : "Para todos";
  return `${who} · ${reward.repeatable ? "se puede repetir" : "de una vez"}`;
}
