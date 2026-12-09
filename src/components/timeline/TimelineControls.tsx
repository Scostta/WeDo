"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { segmentClass } from "@/components/segmented";
import { focusRing } from "@/components/ui";
import { dayLabel, shiftDays, weekLabel } from "@/lib/timeline";
import { useGroupHref } from "@/lib/use-group";
import { useTimeline } from "./TimelineProvider";

const arrow = `grid size-11 shrink-0 place-items-center rounded-xl text-ink-2 hover:bg-segment ${focusRing}`;

/** Second header row of «Timeline»: week arrows, the date (tap: back to today) and Día/Semana. */
export function TimelineControls() {
  const { monday, selected, today, view, setView, days } = useTimeline();
  const href = useGroupHref();
  const label = view === "day" ? dayLabel(selected, today) : weekLabel(monday);
  const isCurrentWeek = days.includes(today);
  const vista = view === "week" ? "&vista=semana" : "";

  return (
    <div className="flex w-full items-center gap-1">
      <Link href={href(`/timeline?semana=${shiftDays(monday, -7)}${vista}`)} scroll={false} aria-label="Semana anterior" className={arrow}>
        <ChevronLeft aria-hidden size={20} strokeWidth={2} />
      </Link>
      {isCurrentWeek ? (
        <p aria-live="polite" className="min-w-0 flex-1 truncate text-center text-sm font-semibold text-ink-2">
          {label}
        </p>
      ) : (
        <Link
          href={href(view === "week" ? "/timeline?vista=semana" : "/timeline")}
          scroll={false}
          aria-label={`${label}. Volver a hoy`}
          className={`min-w-0 flex-1 truncate rounded-lg py-3 text-center text-sm font-semibold text-ink-2 ${focusRing}`}
        >
          {label}
        </Link>
      )}
      <Link href={href(`/timeline?semana=${shiftDays(monday, 7)}${vista}`)} scroll={false} aria-label="Semana siguiente" className={arrow}>
        <ChevronRight aria-hidden size={20} strokeWidth={2} />
      </Link>
      <div role="group" aria-label="Vista" className="ml-1 flex shrink-0 rounded-xl bg-segment p-1">
        <button type="button" aria-pressed={view === "day"} onClick={() => setView("day")} className={segmentClass(view === "day")}>
          Día
        </button>
        <button type="button" aria-pressed={view === "week"} onClick={() => setView("week")} className={segmentClass(view === "week")}>
          Semana
        </button>
      </div>
    </div>
  );
}
