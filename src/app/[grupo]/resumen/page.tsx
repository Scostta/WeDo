import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { getISOWeek, parseISO } from "date-fns";
import { BadgeCheck, BellPlus, CalendarRange, ChevronLeft, ChevronRight, Users } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { PointsPill, PointsStar } from "@/components/Points";
import { Header } from "@/components/Header";
import { RemindButton } from "@/components/summary/RemindButton";
import { focusRing, primaryButtonBase } from "@/components/ui";
import { CATEGORY_CHIP } from "@/lib/colors";
import { formatWhen, isOverdue, localDate } from "@/lib/dates";
import { getActiveGroup } from "@/lib/groups";
import { groupPath } from "@/lib/group-path";
import { weeklyInsights, weeklyRecap, type Insight } from "@/lib/insights";
import { getPointsSummary, getWeekPointsByPerson, type PointsSummary } from "@/lib/rewards-server";
import { getSummaryData } from "@/lib/tasks";
import { isDay, shiftDays, weekLabel, weekStart } from "@/lib/timeline";

export const metadata: Metadata = { title: "Resumen" };

const card = "flex flex-col rounded-card border border-border bg-surface";
const heading = "text-base font-semibold text-title";
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const arrow = `grid size-11 shrink-0 place-items-center rounded-full border border-border bg-surface ${focusRing}`;

/** «+9 puntos esta semana · Te faltan 3 para «Desayuno en la cama»»: only my points. Opens Grupo › Premios. */
function PointsCard({ groupId, summary, isCurrent }: { groupId: string; summary: PointsSummary; isCurrent: boolean }) {
  const earned = `${summary.weekPoints > 0 ? "+" : ""}${plural(summary.weekPoints, "punto", "puntos")} ${isCurrent ? "esta semana" : "esa semana"}`;
  const next = !isCurrent
    ? null
    : summary.nearest
      ? `Te faltan ${summary.nearest.missing} para «${summary.nearest.title}»`
      : summary.canRedeem
        ? "Ya puedes canjear un premio"
        : "Propón un premio en Grupo";
  return (
    <Link
      href={groupPath(groupId, "/grupo")}
      className={`flex items-center gap-3.5 rounded-card bg-cat-amber-bg p-4 text-cat-amber-fg ${focusRing}`}
    >
      <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-surface">
        <PointsStar size={22} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[17px] font-bold">{earned}</span>
        {next ? <span className="text-xs">{next}</span> : null}
      </span>
      <ChevronRight aria-hidden size={18} />
    </Link>
  );
}

function WeekNav({ groupId, monday, current }: { groupId: string; monday: string; current: string }) {
  const name =
    monday === current
      ? "Esta semana"
      : monday === shiftDays(current, -7)
        ? "Semana pasada"
        : monday === shiftDays(current, 7)
          ? "Próxima semana"
          : `Semana ${getISOWeek(parseISO(monday))}`;
  return (
    <div className="flex w-full items-center justify-between gap-2">
      <Link href={groupPath(groupId, `/resumen?semana=${shiftDays(monday, -7)}`)} scroll={false} aria-label="Semana anterior" className={`${arrow} text-ink`}>
        <ChevronLeft aria-hidden size={20} strokeWidth={2} />
      </Link>
      <div className="flex min-w-0 flex-col items-center">
        <span className="text-[15px] font-semibold text-ink">{name}</span>
        <span className="text-xs text-ink-2">
          {weekLabel(monday)} · semana {getISOWeek(parseISO(monday))}
        </span>
      </div>
      {monday >= current ? (
        <button type="button" disabled aria-label="Semana siguiente" className={`${arrow} text-ink-3`}>
          <ChevronRight aria-hidden size={20} strokeWidth={2} />
        </button>
      ) : (
        <Link href={groupPath(groupId, `/resumen?semana=${shiftDays(monday, 7)}`)} scroll={false} aria-label="Semana siguiente" className={`${arrow} text-ink`}>
          <ChevronRight aria-hidden size={20} strokeWidth={2} />
        </Link>
      )}
    </div>
  );
}

const INSIGHT_ICON: Record<Insight["kind"], ReactNode> = {
  overloaded: <Users size={18} strokeWidth={2} />,
  busy_day: <CalendarRange size={18} strokeWidth={2} />,
  late_category: <BellPlus size={18} strokeWidth={2} />,
  on_time: <BadgeCheck size={18} strokeWidth={2} />,
};

function InsightCard({ groupId, insight }: { groupId: string; insight: Insight }) {
  const tile = insight.color
    ? CATEGORY_CHIP[insight.color]
    : insight.kind === "busy_day"
      ? "bg-accent text-ink"
      : "bg-primary-tint text-primary";
  return (
    <li className={`${card} flex-row items-start gap-3 p-3.5`}>
      <span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-xl ${tile}`}>
        {INSIGHT_ICON[insight.kind]}
      </span>
      <div className="flex flex-1 flex-col gap-2">
        <p className="text-sm leading-[1.4] text-ink">
          {insight.segments.map((s, i) => (s.strong ? <strong key={i} className="font-semibold">{s.text}</strong> : <span key={i}>{s.text}</span>))}
        </p>
        {insight.action.kind === "link" ? (
          <Link href={groupPath(groupId, insight.action.href)} className={`${primaryButtonBase} h-11 self-start text-[13px]`}>
            {insight.action.label}
          </Link>
        ) : (
          <RemindButton label={insight.action.label} categoryId={insight.action.categoryId} minutes={insight.action.minutes} />
        )}
      </div>
    </li>
  );
}

type Props = PageProps<"/[grupo]/resumen">;

async function Summary({ params: route, searchParams }: Props) {
  const [{ active }, params] = await Promise.all([route.then((p) => getActiveGroup(p.grupo)), searchParams]);
  const now = new Date();
  const current = weekStart(localDate(now));
  const monday = weekStart(isDay(params.semana) ? params.semana : localDate(now));
  const [data, points, pointsByPerson] = await Promise.all([
    getSummaryData(active.id, monday),
    getPointsSummary(active.id, monday, monday === current),
    getWeekPointsByPerson(active.id, monday),
  ]);
  const recap = weeklyRecap(data.tasks, data.members, data.categories, monday, now);
  // Insights talk about «now»: only for the current week.
  const insights =
    monday === current
      ? weeklyInsights({ tasks: data.tasks, open: data.open, members: data.members, categories: data.categories, monday, now })
      : [];
  const isCurrent = monday === current;
  const percent = recap.total ? Math.round((recap.done / recap.total) * 100) : 0;
  const footer = [
    recap.remaining ? `Quedan ${recap.remaining}` : recap.total ? "Todo hecho" : null,
    recap.overdue ? plural(recap.overdue, "vencida", "vencidas") : null,
    isCurrent && recap.daysAhead ? `${plural(recap.daysAhead, "día", "días")} por delante` : null,
  ].filter(Boolean);
  const name = (userId: string) => data.members.find((m) => m.userId === userId)?.displayName ?? "?";
  const photo = (userId: string | null) => data.members.find((m) => m.userId === userId)?.photo ?? null;

  return (
    <>
      <Header params={route} title="Resumen">
        <WeekNav groupId={active.id} monday={monday} current={current} />
      </Header>
      <main className="flex flex-col gap-3.5 px-5 pt-1 pb-6">
        <section aria-labelledby="done-title" className="flex flex-col gap-3 rounded-[20px] bg-ink p-[18px] text-white">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="done-title" className="text-xs font-semibold tracking-[0.4px] text-white/75">
              {isCurrent ? "LOGRADO ESTA SEMANA" : "LOGRADO ESA SEMANA"}
            </h2>
            <span className={`text-xs font-semibold ${recap.delta > 0 ? "text-on-dark-positive" : "text-white/75"}`}>
              {recap.delta > 0 ? `+${recap.delta}` : recap.delta < 0 ? `−${-recap.delta}` : "Igual que"}
              {recap.delta === 0 ? " la semana pasada" : " vs. semana pasada"}
            </span>
          </div>
          {recap.total ? (
            <>
              <p className="flex items-baseline gap-2">
                <span className="text-5xl leading-none font-bold">{recap.done}</span>
                <span className="text-base text-white/85">de {plural(recap.total, "tarea hecha", "tareas hechas")}</span>
              </p>
              <div
                role="progressbar"
                aria-label="Tareas hechas esta semana"
                aria-valuemin={0}
                aria-valuemax={recap.total}
                aria-valuenow={recap.done}
                className="h-2.5 overflow-hidden rounded-full bg-white/15"
              >
                <div className="h-full rounded-full bg-on-dark-accent" style={{ width: `${percent}%` }} />
              </div>
              {footer.length ? <p className="text-[13px] text-white/85">{footer.join(" · ")}</p> : null}
            </>
          ) : (
            <p className="text-[15px] text-white/85">No hay tareas con fecha esta semana.</p>
          )}
        </section>

        <PointsCard groupId={active.id} summary={points} isCurrent={isCurrent} />

        {recap.total ? (
          <>
            <section aria-labelledby="people-title" className={`${card} gap-3 p-4`}>
              <div className="flex items-baseline justify-between gap-2">
                <h2 id="people-title" className={heading}>
                  Por persona
                </h2>
                <span className="text-xs text-ink-2">Tareas · puntos de la semana</span>
              </div>
              <ul className="flex flex-col gap-3">
                {recap.byPerson.map((p) => (
                  <li key={p.userId} className="flex items-center gap-2.5">
                    <Avatar name={p.name} photo={photo(p.userId)} size={30} />
                    <span className="w-16 truncate text-sm">{p.name}</span>
                    <span aria-hidden className="h-2 flex-1 overflow-hidden rounded-full bg-divider">
                      <span className="block h-full rounded-full bg-primary" style={{ width: `${p.total ? (p.done / p.total) * 100 : 0}%` }} />
                    </span>
                    <span className="w-10 text-right text-[13px] font-semibold" aria-label={`${p.done} de ${p.total} hechas`}>
                      {p.done}/{p.total}
                    </span>
                    {/* Members in their fixed order, never ranked by points. */}
                    <PointsPill points={pointsByPerson.get(p.userId) ?? 0} size="row" />
                  </li>
                ))}
              </ul>
            </section>

            <section aria-labelledby="cats-title" className={`${card} gap-2.5 p-4`}>
              <h2 id="cats-title" className={heading}>
                Por categoría
              </h2>
              <ul className="grid grid-cols-2 gap-2">
                {recap.byCategory.map((c) => (
                  <li
                    key={c.id ?? "none"}
                    className={`flex flex-col gap-1.5 rounded-xl px-3 py-2.5 ${c.color ? CATEGORY_CHIP[c.color] : "bg-segment text-ink-2"}`}
                  >
                    <span className="text-[13px] font-semibold">{c.name}</span>
                    <span className="text-[22px] leading-none font-bold" aria-label={`${c.done} de ${c.total} hechas`}>
                      {c.done}/{c.total}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </>
        ) : null}

        <section aria-labelledby="missing-title" className="flex flex-col gap-2">
          <h2 id="missing-title" className={heading}>
            Lo que falta
          </h2>
          {recap.missing.length ? (
            <ul className={card}>
              {recap.missing.map((t) => (
                <li key={t.id} className="border-divider not-first:border-t">
                  <Link href={groupPath(active.id, `/tareas?tarea=${t.id}`)} className={`flex min-h-12 items-center gap-2.5 px-3.5 py-2 ${focusRing}`}>
                    <Avatar name={t.assigneeId ? name(t.assigneeId) : null} photo={photo(t.assigneeId)} size={24} />
                    <span className="flex-1 text-sm text-ink">{t.title}</span>
                    {isOverdue(t, now) ? (
                      <span className="rounded-full bg-danger-bg px-2 py-0.5 text-xs font-semibold text-danger">Vencida</span>
                    ) : t.dueAt ? (
                      <span className="text-xs text-ink-2">{formatWhen(t.dueAt, t.allDay, now)}</span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-2">Nada pendiente esta semana.</p>
          )}
        </section>

        {insights.length ? (
          <section aria-labelledby="insights-title" className="flex flex-col gap-2">
            <h2 id="insights-title" className={heading}>
              Insights
            </h2>
            <ul className="flex flex-col gap-2">
              {insights.map((insight) => (
                <InsightCard key={insight.kind} groupId={active.id} insight={insight} />
              ))}
            </ul>
          </section>
        ) : null}
      </main>
    </>
  );
}

export default function ResumenPage({ params, searchParams }: Props) {
  return (
    <Suspense
      fallback={
        <Header params={params} title="Resumen">
          <div className="h-11 flex-1 rounded-xl bg-segment" />
        </Header>
      }
    >
      <Summary params={params} searchParams={searchParams} />
    </Suspense>
  );
}
