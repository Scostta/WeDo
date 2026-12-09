import { formatInTimeZone } from "date-fns-tz";
import { daysFromToday, formatWhen, TIME_ZONE } from "@/lib/dates";

export const NOTIFICATION_TYPES = [
  "assigned",
  "reminder",
  "done",
  "comment",
  "daily_digest",
  "reward_redeemed",
  "reward_delivered",
  "reward_price_changed",
  "points_to_confirm",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export type AppNotification = {
  id: string;
  type: NotificationType;
  groupId: string | null;
  taskId: string | null;
  payload: {
    actor_id?: string | null;
    actor_name?: string | null;
    title?: string;
    due_at?: string | null;
    all_day?: boolean;
    comment?: string;
    remind_minutes?: number;
    today?: number;
    overdue?: number;
    // Rewards (written by pb_hooks).
    by?: string;
    cost?: number;
    oldCost?: number;
    newCost?: number;
    rewardId?: string;
    redemptionId?: string;
    points?: number;
    assignee?: string;
  };
  /** A redemption that's no longer pending: no «Ya se lo he dado». */
  settled?: "delivered" | "cancelled";
  /** A «Confirmar» whose task was marked pending again: nothing to confirm. */
  undone?: boolean;
  readAt: string | null;
  respondedAt: string | null;
  createdAt: string;
};

/** Where tapping a notification goes: the task in its group's list (without a group, the app's start). */
export function notificationHref(n: Pick<AppNotification, "groupId" | "taskId"> & { type?: NotificationType }): string {
  if (!n.groupId) return "/";
  if (n.type?.startsWith("reward_")) return `/${n.groupId}/grupo`;
  return `/${n.groupId}/tareas${n.taskId ? `?tarea=${n.taskId}` : ""}`;
}

export type Segment = { text: string; strong?: boolean };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** «en 30 min», «en 1 h», «en 1 día», «ahora». */
export function dueIn(minutes: number): string {
  if (minutes <= 0) return "ahora";
  if (minutes % 1440 === 0) return `en ${plural(minutes / 1440, "día", "días")}`;
  if (minutes % 60 === 0) return `en ${minutes / 60} h`;
  return `en ${minutes} min`;
}

/** «ahora», «hace 5 min», then the time («11:30»): the list is grouped by day. */
export function timeAgo(iso: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "ahora";
  if (minutes < 60) return `hace ${minutes} min`;
  return formatInTimeZone(new Date(iso), TIME_ZONE, "HH:mm");
}

const WEEKDAYS = ["LUNES", "MARTES", "MIÉRCOLES", "JUEVES", "VIERNES", "SÁBADO", "DOMINGO"];

/** Section heading of the bell list: «HOY», «AYER», «LUNES 30». */
export function dayHeading(iso: string, now: Date): string {
  const diff = daysFromToday(new Date(iso), now);
  if (diff === 0) return "HOY";
  if (diff === -1) return "AYER";
  const d = new Date(iso);
  return `${WEEKDAYS[Number(formatInTimeZone(d, TIME_ZONE, "i")) - 1]} ${formatInTimeZone(d, TIME_ZONE, "d")}`;
}

/** The sentence of a notification in the bell, with names and titles in bold. */
export function describeNotification(n: AppNotification, now: Date): { segments: Segment[]; meta: string } {
  const p = n.payload;
  const actor = p.actor_name ?? "Alguien";
  const title = p.title ?? "una tarea";
  const ago = timeAgo(n.createdAt, now);
  switch (n.type) {
    case "assigned":
      return {
        segments: [{ text: actor, strong: true }, { text: " te ha asignado " }, { text: title, strong: true }],
        meta: p.due_at ? `${formatWhen(p.due_at, Boolean(p.all_day), now)} · ${ago}` : ago,
      };
    case "reminder":
      return {
        segments: [
          { text: "Recordatorio: " },
          { text: title, strong: true },
          { text: ` vence ${dueIn(p.remind_minutes ?? 0)}` },
        ],
        meta: ago,
      };
    case "done":
      return {
        segments: [{ text: actor, strong: true }, { text: " ha completado " }, { text: title, strong: true }],
        meta: ago,
      };
    case "comment":
      return {
        segments: [
          { text: actor, strong: true },
          { text: " comentó en " },
          { text: title, strong: true },
          { text: p.comment ? `: “${p.comment}”` : "" },
        ],
        meta: ago,
      };
    case "reward_redeemed":
      return {
        segments: [{ text: p.by ?? "Alguien", strong: true }, { text: " ha canjeado " }, { text: p.title ?? "un premio", strong: true }],
        meta: `${plural(p.cost ?? 0, "punto", "puntos")} · ${ago}`,
      };
    case "reward_delivered":
      return {
        segments: [{ text: p.by ?? "Alguien", strong: true }, { text: " te ha dado " }, { text: p.title ?? "tu premio", strong: true }],
        meta: ago,
      };
    case "reward_price_changed":
      return {
        segments: [
          { text: p.by || "Alguien", strong: true },
          { text: " ha cambiado el precio de " },
          { text: p.title ?? "un premio", strong: true },
          { text: `: ${p.oldCost} → ${p.newCost}` },
        ],
        meta: ago,
      };
    case "points_to_confirm":
      return {
        segments: [
          { text: p.assignee ?? "Alguien", strong: true },
          { text: " ha completado " },
          { text: title, strong: true },
        ],
        meta: `${plural(p.points ?? 1, "punto", "puntos")} por confirmar · ${ago}`,
      };
    case "daily_digest":
      return {
        segments: [
          { text: "Hoy tienes " },
          { text: plural(p.today ?? 0, "tarea", "tareas"), strong: true },
          { text: p.overdue ? ` y ${plural(p.overdue, "vencida", "vencidas")}` : "" },
        ],
        meta: ago,
      };
  }
}

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export type PushMessage = { title: string; body: string; url: string; tag: string };

/** What the phone shows for a notification. Tapping it opens the task. */
export function pushMessage(n: AppNotification, now: Date): PushMessage {
  const p = n.payload;
  const actor = p.actor_name ?? "Alguien";
  const title = p.title ?? "Una tarea";
  const url = notificationHref(n);
  const base = { url, tag: n.id };
  switch (n.type) {
    case "assigned":
      return {
        ...base,
        title: `${actor} te ha asignado una tarea`,
        body: p.due_at ? `${title} · ${formatWhen(p.due_at, Boolean(p.all_day), now)}` : title,
      };
    case "reminder":
      // The real date, not «in 30 min»: quiet hours may have held the push back.
      return {
        ...base,
        title: `Recordatorio: ${title}`,
        body: p.due_at
          ? `${p.all_day ? "Es para" : "Vence"} ${lowerFirst(formatWhen(p.due_at, Boolean(p.all_day), now))}`
          : `Vence ${dueIn(p.remind_minutes ?? 0)}`,
      };
    case "done":
      return { ...base, title: `${actor} ha completado una tarea`, body: title };
    case "comment":
      return { ...base, title: `${actor} comentó en «${title}»`, body: p.comment ?? "" };
    case "reward_redeemed":
      return {
        ...base,
        title: `${p.by ?? "Alguien"} ha canjeado un premio`,
        body: `${p.title ?? ""} · ${plural(p.cost ?? 0, "punto", "puntos")}. Cuando se lo des, márcalo como entregado.`,
      };
    case "reward_delivered":
      return { ...base, title: `${p.by ?? "Alguien"} te ha dado tu premio`, body: p.title ?? "" };
    case "reward_price_changed":
      return {
        ...base,
        title: `Nuevo precio: ${p.title ?? "un premio"}`,
        body: `${p.by || "Alguien"} lo ha cambiado de ${p.oldCost} a ${p.newCost} puntos.`,
      };
    case "points_to_confirm":
      return {
        ...base,
        title: "¿Confirmas una tarea?",
        body: `${p.assignee ?? "Alguien"} ha completado «${title}»: ${plural(p.points ?? 1, "punto", "puntos")}.`,
      };
    case "daily_digest":
      return {
        ...base,
        title: "Tu día en WeDo",
        body: `Hoy tienes ${plural(p.today ?? 0, "tarea", "tareas")}${p.overdue ? ` y ${plural(p.overdue, "vencida", "vencidas")}` : ""}.`,
      };
  }
}
