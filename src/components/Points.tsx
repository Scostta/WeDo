import { Star } from "lucide-react";
import { pointsLabel } from "@/lib/points";

/** The amber star of points (a stroke icon with a soft fill; not an emoji). */
export function PointsStar({ size = 14 }: { size?: number }) {
  return <Star aria-hidden size={size} strokeWidth={2} className="shrink-0 fill-cat-amber-dot text-cat-amber-fg" />;
}

/**
 * «★ 3» on amber: a task's points (card), someone's points of the week
 * (Resumen › «Por persona», `row`) or my balance (header). Screen readers
 * hear `spoken` («3 puntos» by default) instead of the bare number.
 */
export function PointsPill({ points, size = "sm", spoken }: { points: number; size?: "sm" | "row" | "md"; spoken?: string }) {
  const box = {
    sm: "h-5 gap-0.5 px-1.5 text-[11px]",
    row: "h-6 min-w-[46px] justify-center gap-[3px] px-2 text-xs",
    md: "h-9 gap-1 px-3 text-sm",
  }[size];
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full bg-cat-amber-bg font-bold text-cat-amber-fg ${box}`}>
      <PointsStar size={{ sm: 11, row: 12, md: 15 }[size]} />
      <span aria-hidden>{points}</span>
      <span className="sr-only">{spoken ?? pointsLabel(points)}</span>
    </span>
  );
}
