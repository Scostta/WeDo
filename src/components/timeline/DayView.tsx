"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Avatar, UNASSIGNED_LABEL } from "@/components/Avatar";
import { StretchedLink } from "@/components/StretchedLink";
import { focusRing } from "@/components/ui";
import { CATEGORY_DOT } from "@/lib/colors";
import { isOverdue, TIME_ZONE } from "@/lib/dates";
import type { TimelineTask } from "@/lib/tasks";
import { DAY_LETTERS, DAY_NAMES, dayItems } from "@/lib/timeline";
import { formatInTimeZone } from "date-fns-tz";
import { parseISO } from "date-fns";
import { cardNote } from "./meta";
import { useTimeline } from "./TimelineProvider";

const hhmm = (d: Date | string) => formatInTimeZone(typeof d === "string" ? new Date(d) : d, TIME_ZONE, "HH:mm");

/** Link that opens a task's detail over the Timeline, keeping the week in the URL. */
export function useDetailHref() {
  const pathname = usePathname();
  const params = useSearchParams();
  return (taskId: string) => {
    const next = new URLSearchParams(params);
    next.set("tarea", taskId);
    return `${pathname}?${next}`;
  };
}

function DayStrip() {
  const { days, selected, today, select, byDay, categories, now } = useTimeline();
  const colorOf = (t: TimelineTask) => {
    if (isOverdue(t, now)) return "bg-danger";
    const category = categories.find((c) => c.id === t.categoryId);
    return category ? CATEGORY_DOT[category.color] : "bg-ink-3";
  };

  return (
    <div role="group" aria-label="Días de la semana" className="grid grid-cols-7 gap-1 px-5 pb-3">
      {days.map((day, i) => {
        const tasks = byDay.get(day) ?? [];
        const on = day === selected;
        const date = parseISO(day);
        return (
          <button
            key={day}
            type="button"
            aria-pressed={on}
            aria-label={`${DAY_NAMES[i]} ${date.getDate()}, ${tasks.length === 1 ? "1 tarea" : `${tasks.length} tareas`}`}
            onClick={() => select(day)}
            className={`flex h-[62px] flex-col items-center justify-center gap-1 rounded-xl ${
              on ? "bg-ink text-white" : day === today ? "bg-surface shadow-sm" : ""
            } ${focusRing}`}
          >
            {/* Letter drawn with CSS: the button's name is the full day («Lunes 30, 2 tareas»). */}
            <span
              aria-hidden
              data-letter={DAY_LETTERS[i]}
              className={`text-[11px] before:content-[attr(data-letter)] ${on ? "text-white/75" : "text-ink-2"}`}
            />
            <span className={`text-base font-semibold ${on ? "text-white" : "text-ink"}`}>{date.getDate()}</span>
            <span aria-hidden className="flex h-[5px] gap-[2px]">
              {tasks.slice(0, 4).map((t) => (
                <span key={t.id} className={`size-[5px] rounded-full ${colorOf(t)}`} />
              ))}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** «Día»: the 7-day strip and the selected day as a vertical timeline with the «now» line. */
export function DayView() {
  const { selected, today, byDay, categories, now, memberName, memberPhoto } = useTimeline();
  const href = useDetailHref();
  const items = dayItems(byDay.get(selected) ?? [], selected === today ? now : null);
  const hasTasks = items.some((it) => it.kind === "task");

  return (
    <>
      <DayStrip />
      <div className="relative px-5 pt-1 pb-6">
        <div aria-hidden className="absolute top-2 bottom-0 left-[83px] w-0.5 bg-border" />
        <ol aria-label="Tareas del día" className="relative flex flex-col gap-3">
          {items.map((it) => {
            if (it.kind === "now") {
              return (
                <li key="now" className="flex items-center gap-3.5" aria-label={`Ahora, ${hhmm(now)}`}>
                  <span className="w-11 shrink-0 text-right text-xs font-bold text-danger">{hhmm(now)}</span>
                  <span aria-hidden className="size-3 shrink-0 rounded-full bg-danger ring-4 ring-bg" />
                  <span aria-hidden className="h-0.5 flex-1 bg-danger" />
                  <span className="text-[11px] font-bold tracking-[0.5px] text-danger">AHORA</span>
                </li>
              );
            }
            const t = it.task;
            const late = isOverdue(t, now);
            const category = categories.find((c) => c.id === t.categoryId);
            const note = cardNote(t, now);
            const name = t.assigneeId ? memberName(t.assigneeId) : null;
            return (
              <li key={t.id} className="flex items-start gap-3.5">
                <span className="w-11 shrink-0 pt-3.5 text-right text-xs leading-tight font-semibold text-ink-2">
                  {t.allDay ? "Todo el día" : hhmm(t.dueAt)}
                </span>
                <span
                  aria-hidden
                  className={`mt-4 size-3 shrink-0 rounded-full ring-4 ring-bg ${late ? "bg-danger" : category ? CATEGORY_DOT[category.color] : "bg-ink-3"}`}
                />
                <div
                  className={`relative flex min-w-0 flex-1 flex-col gap-1.5 rounded-[14px] border bg-surface px-3 py-2.5 ${
                    late ? "border-danger/25" : "border-border"
                  }`}
                >
                  <StretchedLink
                    href={href(t.id)}
                    title={t.title}
                    className={`text-sm font-medium ${t.doneAt ? "text-ink-2 line-through" : "text-ink"}`}
                  />
                  <span className={`flex items-center gap-1.5 text-xs ${late ? "font-semibold text-danger" : "text-ink-2"}`}>
                    <Avatar name={name} photo={memberPhoto(t.assigneeId)} size={20} />
                    {name ?? UNASSIGNED_LABEL}
                    {note ? ` · ${note}` : ""}
                  </span>
                  {t.stepsTotal > 0 && !t.doneAt ? (
                    <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-divider">
                      <span
                        className={`block h-full rounded-full ${category ? CATEGORY_DOT[category.color] : "bg-ink-3"}`}
                        style={{ width: `${(t.stepsDone / t.stepsTotal) * 100}%` }}
                      />
                    </span>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
        {!hasTasks ? <p className="mt-4 ml-[78px] text-sm text-ink-2">Nada este día.</p> : null}
      </div>
    </>
  );
}
