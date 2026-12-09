/** Points per task (docs/premios.md): normal, big, very big. */
export const POINTS = [1, 3, 5] as const;
export type Points = (typeof POINTS)[number];

export const POINTS_NAME: Record<Points, string> = { 1: "Normal", 3: "Grande", 5: "Muy grande" };

export function isPoints(value: unknown): value is Points {
  return value === 1 || value === 3 || value === 5;
}

/** «1 punto», «3 puntos». */
export function pointsLabel(n: number): string {
  return `${n} ${n === 1 ? "punto" : "puntos"}`;
}

/** A balance: the sum of someone's point events. */
export function balanceOf(events: { delta: number }[]): number {
  return events.reduce((sum, e) => sum + e.delta, 0);
}

/**
 * What the toast says when a task is completed: «+3 para ti», «+1 para
 * Patricia», and «… cuando alguien lo confirme» in groups that confirm first.
 */
export function completedToast(
  points: number,
  assigneeId: string,
  me: string,
  assigneeName: string,
  toConfirm = false,
): string {
  return `+${points} para ${assigneeId === me ? "ti" : assigneeName}${toConfirm ? " cuando alguien lo confirme" : ""}`;
}
