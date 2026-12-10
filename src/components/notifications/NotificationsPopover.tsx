"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { AlarmClock, Bell, ChevronRight, Settings, Sun, X } from "lucide-react";
import {
  acceptAssignment,
  confirmFromNotification,
  deliverFromNotification,
  markAllRead,
  markRead,
  reassignFromNotification,
} from "@/app/actions/notifications";
import { PointsStar } from "@/components/Points";
import { Avatar } from "@/components/Avatar";
import { OptionsSheet } from "@/components/detail/pickers";
import { Popover } from "@/components/Popover";
import { Toast, useFlash } from "@/components/Toast";
import { focusRing, primaryButtonBase, textButtonBase } from "@/components/ui";
import type { Inbox } from "@/lib/inbox";
import { dayHeading, describeNotification, notificationHref, type AppNotification } from "@/lib/notifications";
import { useRealtimeRefresh } from "@/lib/realtime";

function Leading({ n }: { n: AppNotification }) {
  if (n.type === "reminder") {
    return (
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-danger-bg text-danger">
        <AlarmClock size={18} strokeWidth={2} />
      </span>
    );
  }
  if (n.type.startsWith("reward_") || n.type === "points_to_confirm") {
    return (
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-cat-amber-bg">
        <PointsStar size={18} />
      </span>
    );
  }
  if (n.type === "daily_digest") {
    return (
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-tint text-primary">
        <Sun size={18} strokeWidth={2} />
      </span>
    );
  }
  return <Avatar name={n.payload.actor_name ?? "?"} size={40} />;
}

/** The bell in the header and the «Avisos» panel it opens. */
export function NotificationsPopover({ inbox, me, nowIso }: { inbox: Inbox; me: string; nowIso: string }) {
  const [, startTransition] = useTransition();
  const [error, setError] = useFlash();
  const [reassigning, setReassigning] = useState<AppNotification | null>(null);
  // Server time of the render: «hace 5 min» must be the same on server and client.
  const now = new Date(nowIso);

  useRealtimeRefresh(`inbox:${me}`, [{ collection: "notifications", filter: `user = "${me}"` }]);

  const run = (action: () => Promise<{ error?: string }>) =>
    startTransition(async () => {
      const result = await action().catch(() => ({ error: "No se ha podido guardar." }));
      if (result.error) setError(result.error);
    });

  // Group by day, newest first.
  const days: { heading: string; items: AppNotification[] }[] = [];
  for (const n of inbox.items) {
    const heading = dayHeading(n.createdAt, now);
    const last = days.at(-1);
    if (last?.heading === heading) last.items.push(n);
    else days.push({ heading, items: [n] });
  }

  const label = inbox.unread ? `Avisos, ${inbox.unread} sin leer` : "Avisos";

  return (
    <>
      <Popover
        label="Avisos"
        side="right"
        top={76}
        panel
        triggerLabel={label}
        triggerClassName={`relative grid size-11 place-items-center rounded-full border border-border bg-surface text-ink ${focusRing}`}
        trigger={
          <>
            <Bell aria-hidden size={20} strokeWidth={2} />
            {inbox.unread ? (
              <span
                aria-hidden
                className="absolute top-1.5 right-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-semibold text-white"
              >
                {inbox.unread > 9 ? "9+" : inbox.unread}
              </span>
            ) : null}
          </>
        }
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col">
            <h2 className="text-[22px] leading-tight font-bold text-title">Avisos</h2>
            <span className="text-[13px] text-ink-2">{inbox.unread ? `${inbox.unread} sin leer` : "Todo leído"}</span>
          </div>
          <div className="flex items-center gap-1">
            {inbox.unread ? (
              <button type="button" onClick={() => run(markAllRead)} className={`${textButtonBase} px-2 text-[13px]`}>
                Marcar leído
              </button>
            ) : null}
            <Link
              href="/ajustes"
              aria-label="Ajustes de avisos"
              className={`grid size-11 place-items-center rounded-full bg-segment text-ink ${focusRing}`}
            >
              <Settings aria-hidden size={18} strokeWidth={2} />
            </Link>
            <button
              type="button"
              aria-label="Cerrar avisos"
              onClick={(e) => e.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover()}
              className={`grid size-11 place-items-center rounded-full bg-segment text-ink ${focusRing}`}
            >
              <X aria-hidden size={18} strokeWidth={2} />
            </button>
          </div>
        </div>

        {days.length === 0 ? (
          <p className="py-8 text-center text-sm text-ink-2">No tienes avisos.</p>
        ) : (
          days.map((day) => (
            <section key={day.heading} aria-label={day.heading} className="mt-3 flex flex-col gap-2">
              <h3 className="text-xs font-semibold tracking-[0.4px] text-ink-2">{day.heading}</h3>
              <ul className="flex flex-col gap-2">
                {day.items.map((n) => {
                  const { segments, meta } = describeNotification(n, now);
                  const sentence = segments.map((s) => s.text).join("");
                  const pendingAnswer = n.type === "assigned" && !n.respondedAt;
                  return (
                    <li key={n.id} className="flex flex-col gap-3 rounded-card border border-border bg-surface p-3.5">
                      <Link
                        // /ir switches to the notification's group first (a route handler: never prefetch it).
                        href={notificationHref(n)}
                        prefetch={false}
                        onClick={() => {
                          if (!n.readAt) run(() => markRead(n.id));
                        }}
                        aria-label={`${n.readAt ? "" : "Sin leer. "}${sentence}. ${meta}`}
                        className={`flex items-start gap-3 rounded-lg ${focusRing}`}
                      >
                        <Leading n={n} />
                        <span className="flex min-w-0 flex-1 flex-col gap-1">
                          <span className="text-[15px] leading-snug text-ink">
                            {segments.map((s, i) =>
                              s.strong ? (
                                <strong key={i} className="font-semibold">
                                  {s.text}
                                </strong>
                              ) : (
                                <span key={i}>{s.text}</span>
                              ),
                            )}
                          </span>
                          <span className="text-xs text-ink-2">{meta}</span>
                        </span>
                        {n.readAt ? null : <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />}
                      </Link>
                      {pendingAnswer ? (
                        <div className="flex gap-2 pl-[52px]">
                          <button
                            type="button"
                            onClick={() => run(() => acceptAssignment(n.id))}
                            className={`${primaryButtonBase} h-11 text-sm`}
                          >
                            Aceptar
                          </button>
                          <button
                            type="button"
                            onClick={() => setReassigning(n)}
                            className={`inline-flex h-11 items-center rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-ink ${focusRing}`}
                          >
                            Reasignar
                          </button>
                        </div>
                      ) : n.type === "assigned" ? (
                        <span className="pl-[52px] text-xs font-medium text-ink-2">Respondido</span>
                      ) : n.type === "reward_redeemed" && !n.respondedAt && !n.settled ? (
                        <div className="flex gap-2 pl-[52px]">
                          <button
                            type="button"
                            onClick={() => run(() => deliverFromNotification(n.id))}
                            className={`${primaryButtonBase} h-11 text-sm`}
                          >
                            Ya se lo he dado
                          </button>
                        </div>
                      ) : n.type === "points_to_confirm" && !n.respondedAt && !n.undone ? (
                        <div className="flex gap-2 pl-[52px]">
                          <button
                            type="button"
                            onClick={() => run(() => confirmFromNotification(n.id))}
                            className={`${primaryButtonBase} h-11 text-sm`}
                          >
                            Confirmar
                          </button>
                        </div>
                      ) : n.type === "points_to_confirm" ? (
                        <span className="pl-[52px] text-xs font-medium text-ink-2">
                          {n.respondedAt ? "Confirmado" : "Ya no está hecha"}
                        </span>
                      ) : n.type === "reward_redeemed" ? (
                        <span className="pl-[52px] text-xs font-medium text-ink-2">
                          {n.settled === "cancelled" ? "Canje cancelado" : "Entregado"}
                        </span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}

        <Link
          href="/ajustes"
          className={`${textButtonBase} mt-3 gap-1 self-center px-3 text-sm`}
        >
          Elegir qué me avisa en Ajustes
          <ChevronRight aria-hidden size={16} />
        </Link>
      </Popover>

      {reassigning ? (
        <OptionsSheet
          title="Reasignar a…"
          value={me}
          options={inbox.members
            .filter((m) => m.groupId === reassigning.groupId)
            .map((m) => ({ value: m.userId, label: m.displayName, leading: <Avatar name={m.displayName} photo={m.photo} size={30} /> }))}
          onPick={(userId) => {
            if (userId !== me) run(() => reassignFromNotification(reassigning.id, userId));
          }}
          onClose={() => setReassigning(null)}
        />
      ) : null}
      <Toast message={error} />
    </>
  );
}
