import { describe, expect, it, vi } from "vitest";
import { describeNotification, dayHeading, pushMessage, timeAgo, type AppNotification } from "@/lib/notifications";
import { deliverPushes, type Pending, type Prefs, type Subscription } from "@/lib/push/deliver";
import { inQuietHours } from "@/lib/push/quiet";
import { pushSupport } from "@/lib/push/support";

// Friday 4 Dec 2026, 12:41 in Madrid.
const now = new Date("2026-12-04T11:41:00Z");

const base: AppNotification = {
  id: "n1",
  type: "assigned",
  groupId: "g",
  taskId: "t1",
  payload: { actor_name: "Patricia", title: "Llevar el coche al taller", due_at: "2026-12-05T08:00:00Z", all_day: false },
  readAt: null,
  respondedAt: null,
  createdAt: "2026-12-04T11:36:00Z",
};

const text = (n: AppNotification) => describeNotification(n, now).segments.map((s) => s.text).join("");

describe("notification texts (as in the design)", () => {
  it("assigned", () => {
    const d = describeNotification(base, now);
    expect(text(base)).toBe("Patricia te ha asignado Llevar el coche al taller");
    expect(d.segments.filter((s) => s.strong).map((s) => s.text)).toEqual(["Patricia", "Llevar el coche al taller"]);
    expect(d.meta).toBe("Mañana 09:00 · hace 5 min");
  });

  it("reminder", () => {
    expect(text({ ...base, type: "reminder", payload: { title: "Pagar la factura de la luz", remind_minutes: 30 } })).toBe(
      "Recordatorio: Pagar la factura de la luz vence en 30 min",
    );
  });

  it("done and comment", () => {
    expect(text({ ...base, type: "done", payload: { actor_name: "Lucía", title: "Reservar mesa" } })).toBe(
      "Lucía ha completado Reservar mesa",
    );
    expect(
      text({ ...base, type: "comment", payload: { actor_name: "Marcos", title: "Renovar el seguro", comment: "Tengo dos presupuestos" } }),
    ).toBe("Marcos comentó en Renovar el seguro: “Tengo dos presupuestos”");
  });

  it("daily digest", () => {
    expect(text({ ...base, type: "daily_digest", taskId: null, payload: { today: 3, overdue: 1 } })).toBe(
      "Hoy tienes 3 tareas y 1 vencida",
    );
  });

  it("time and day labels", () => {
    expect(timeAgo("2026-12-04T11:41:30Z", now)).toBe("ahora");
    expect(timeAgo("2026-12-04T10:30:00Z", now)).toBe("11:30");
    expect(dayHeading("2026-12-04T08:00:00Z", now)).toBe("HOY");
    expect(dayHeading("2026-12-03T19:47:00Z", now)).toBe("AYER");
    expect(dayHeading("2026-11-30T19:47:00Z", now)).toBe("LUNES 30");
  });

  it("push message opens the task", () => {
    expect(pushMessage(base, now)).toEqual({
      title: "Patricia te ha asignado una tarea",
      body: "Llevar el coche al taller · Mañana 09:00",
      url: "/g/tareas?tarea=t1",
      tag: "n1",
    });
  });

  it("a reminder says the real date (quiet hours may have delayed it)", () => {
    const reminder: AppNotification = {
      ...base,
      type: "reminder",
      payload: { title: "Pagar el IBI", due_at: "2026-12-04T23:00:00Z", all_day: true, remind_minutes: 1440 },
    };
    expect(pushMessage(reminder, now).body).toBe("Es para mañana");
    const timed = { ...reminder, payload: { ...reminder.payload, due_at: "2026-12-04T18:00:00Z", all_day: false } };
    expect(pushMessage(timed, now).body).toBe("Vence hoy 19:00");
  });
});

describe("inQuietHours", () => {
  const at = (madridTime: string) => new Date(`2026-12-04T${madridTime}:00+01:00`);

  it("a window crossing midnight (23:00–08:00)", () => {
    expect(inQuietHours(at("23:30"), "23:00", "08:00")).toBe(true);
    expect(inQuietHours(at("07:59"), "23:00", "08:00")).toBe(true);
    expect(inQuietHours(at("08:00"), "23:00", "08:00")).toBe(false);
    expect(inQuietHours(at("12:00"), "23:00", "08:00")).toBe(false);
  });

  it("a window within the day (14:00–16:00)", () => {
    expect(inQuietHours(at("15:00"), "14:00", "16:00")).toBe(true);
    expect(inQuietHours(at("16:00"), "14:00", "16:00")).toBe(false);
  });

  it("off without times or with an empty window", () => {
    expect(inQuietHours(at("23:30"), null, null)).toBe(false);
    expect(inQuietHours(at("23:30"), "08:00", "08:00")).toBe(false);
  });

  it("uses Madrid time in summer too", () => {
    expect(inQuietHours(new Date("2027-07-01T21:30:00Z"), "23:00", "08:00")).toBe(true); // 23:30 in Madrid
  });
});

describe("pushSupport", () => {
  const env = { maxTouchPoints: 5, standalone: false, hasServiceWorker: true, hasPushManager: true, hasNotification: true };
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15";
  const ipad = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15";
  const android = "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 Chrome/140.0 Mobile";

  it("iPhone or iPad in Safari: install first", () => {
    expect(pushSupport({ ...env, userAgent: iphone })).toBe("ios-install");
    expect(pushSupport({ ...env, userAgent: ipad })).toBe("ios-install");
  });

  it("installed on iPhone: available", () => {
    expect(pushSupport({ ...env, userAgent: iphone, standalone: true })).toBe("available");
  });

  it("Android: available; without push APIs: unsupported", () => {
    expect(pushSupport({ ...env, userAgent: android })).toBe("available");
    expect(pushSupport({ ...env, userAgent: android, hasPushManager: false })).toBe("unsupported");
  });
});

describe("deliverPushes", () => {
  const prefs: Prefs = { on_assign: true, on_remind: true, on_done: true, on_comment: true, daily_digest: true, on_rewards: true, quiet_from: null, quiet_to: null };
  const sub = { endpoint: "https://push.test/1", p256dh: "k", auth: "a" };
  const pending = (extra: Partial<Pending> = {}): Pending => ({ ...base, userId: "u", prefs, subscriptions: [sub], ...extra });

  type Send = (s: Subscription, payload: string) => Promise<void>;
  function deps(list: Pending[], send = vi.fn<Send>(async () => {})) {
    return {
      pending: async () => list,
      markHandled: vi.fn(async () => {}),
      removeSubscriptions: vi.fn(async () => {}),
      send,
      now,
    };
  }

  it("sends and marks as handled", async () => {
    const d = deps([pending()]);
    expect(await deliverPushes(d)).toMatchObject({ sent: 1, waiting: 0 });
    expect(d.send).toHaveBeenCalledWith(sub, expect.stringContaining("Patricia te ha asignado una tarea"));
    expect(d.markHandled).toHaveBeenCalledWith(["n1"]);
  });

  it("skips (and marks) when the preference is off, it's over a day old or there are no devices", async () => {
    const d = deps([
      pending({ id: "off", prefs: { ...prefs, on_assign: false } }),
      pending({ id: "old", createdAt: "2026-12-03T10:00:00Z" }),
      pending({ id: "nodevice", subscriptions: [] }),
    ]);
    expect(await deliverPushes(d)).toMatchObject({ sent: 0, skipped: 3 });
    expect(d.send).not.toHaveBeenCalled();
    expect(d.markHandled).toHaveBeenCalledWith(["off", "old", "nodevice"]);
  });

  it("rewards follow the «Premios» preference", async () => {
    const d = deps([
      pending({ id: "off", type: "reward_redeemed", prefs: { ...prefs, on_rewards: false } }),
      pending({ id: "on", type: "reward_delivered", prefs }),
    ]);
    expect(await deliverPushes(d)).toMatchObject({ sent: 1, skipped: 1 });
  });

  it("waits during quiet hours (not marked, so it goes out later)", async () => {
    const d = deps([pending({ prefs: { ...prefs, quiet_from: "12:00", quiet_to: "13:00" } })]);
    expect(await deliverPushes(d)).toMatchObject({ waiting: 1, sent: 0 });
    expect(d.send).not.toHaveBeenCalled();
    expect(d.markHandled).not.toHaveBeenCalled();
  });

  it("forgets devices that are gone (410) and retries on temporary errors", async () => {
    const send = vi.fn<Send>(async (s) => {
      throw Object.assign(new Error("push failed"), { statusCode: s.endpoint.endsWith("gone") ? 410 : 503 });
    });
    const d = deps(
      [pending({ id: "a", subscriptions: [{ ...sub, endpoint: "https://push.test/gone" }] }), pending({ id: "b" })],
      send,
    );
    expect(await deliverPushes(d)).toMatchObject({ removed: 1, waiting: 1 });
    expect(d.removeSubscriptions).toHaveBeenCalledWith(["https://push.test/gone"]);
    expect(d.markHandled).toHaveBeenCalledWith(["a"]);
  });

  it("no prefs saved yet means everything on", async () => {
    const d = deps([pending({ prefs: null })]);
    expect(await deliverPushes(d)).toMatchObject({ sent: 1 });
  });
});

describe("reward notifications", () => {
  const reward = (type: AppNotification["type"], payload: AppNotification["payload"]): AppNotification => ({
    ...base,
    type,
    taskId: null,
    payload,
  });

  it("texts in the bell (as in the design)", () => {
    const redeemed = reward("reward_redeemed", { by: "Lucía", title: "Me libro de fregar un día", cost: 10, redemptionId: "r" });
    expect(text(redeemed)).toBe("Lucía ha canjeado Me libro de fregar un día");
    expect(describeNotification(redeemed, now).meta).toBe("10 puntos · hace 5 min");
    expect(text(reward("reward_delivered", { by: "Patricia", title: "Desayuno en la cama" }))).toBe(
      "Patricia te ha dado Desayuno en la cama",
    );
    expect(text(reward("reward_price_changed", { by: "Marcos", title: "Cine", oldCost: 10, newCost: 15 }))).toBe(
      "Marcos ha cambiado el precio de Cine: 10 → 15",
    );
  });

  it("a task to confirm: in the bell and in push (it opens the task)", () => {
    const n: AppNotification = { ...base, type: "points_to_confirm", payload: { title: "Bajar la basura", points: 3, assignee: "Marcos" } };
    expect(text(n)).toBe("Marcos ha completado Bajar la basura");
    expect(describeNotification(n, now).meta).toBe("3 puntos por confirmar · hace 5 min");
    expect(pushMessage(n, now)).toMatchObject({
      title: "¿Confirmas una tarea?",
      body: "Marcos ha completado «Bajar la basura»: 3 puntos.",
      url: "/g/tareas?tarea=t1",
    });
  });

  it("push texts, opening Grupo › Premios", () => {
    expect(pushMessage(reward("reward_redeemed", { by: "Lucía", title: "Cine", cost: 10 }), now)).toMatchObject({
      title: "Lucía ha canjeado un premio",
      body: "Cine · 10 puntos. Cuando se lo des, márcalo como entregado.",
      url: "/g/grupo",
    });
    expect(pushMessage(reward("reward_price_changed", { by: "Marcos", title: "Cine", oldCost: 10, newCost: 15 }), now)).toMatchObject({
      title: "Nuevo precio: Cine",
      body: "Marcos lo ha cambiado de 10 a 15 puntos.",
    });
  });

});
