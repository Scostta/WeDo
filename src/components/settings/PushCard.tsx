"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { BellRing, Share, SquarePlus } from "lucide-react";
import { deletePushSubscription, savePushSubscription } from "@/app/actions/notifications";
import { focusRing, primaryButtonBase } from "@/components/ui";
import { pushSupport, type PushSupport } from "@/lib/push/support";
import { registerServiceWorker } from "@/lib/sw";

const noop = () => () => {};

export function detectPushSupport(): PushSupport {
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return pushSupport({
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
    standalone,
    hasServiceWorker: "serviceWorker" in navigator,
    hasPushManager: "PushManager" in window,
    hasNotification: "Notification" in window,
  });
}

/** VAPID public key (base64url) as the bytes PushManager wants. */
function keyBytes(base64url: string) {
  const base64 = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

async function currentSubscription() {
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/** The subscription as the server stores it. */
function subscriptionInput(sub: PushSubscription) {
  const json = sub.toJSON();
  return { endpoint: sub.endpoint, p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "" };
}

/**
 * Signing out: this device stops getting this person's pushes (the next person
 * to sign in here must not see them). Best effort, never blocks for long.
 */
export async function forgetPushOnThisDevice() {
  if (!("serviceWorker" in navigator)) return;
  const forget = async () => {
    const sub = await currentSubscription();
    if (!sub) return;
    await deletePushSubscription(sub.endpoint).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  };
  await Promise.race([forget().catch(() => {}), new Promise((resolve) => setTimeout(resolve, 3000))]);
}

const card = "flex flex-col gap-3 rounded-card border border-border bg-surface p-4";

/**
 * «Avisos en este dispositivo»: turn push on/off here. The permission is only
 * asked after tapping «Activar avisos». On an iPhone that hasn't installed
 * WeDo, explains how to install it (push only works installed).
 */
export function PushCard() {
  const support = useSyncExternalStore<PushSupport | "unknown">(noop, detectPushSupport, () => "unknown");
  const [permission, setPermission] = useState<NotificationPermission | null>(null);
  const [subscribed, setSubscribed] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (support !== "available") return;
    let alive = true;
    currentSubscription().then((sub) => {
      if (!alive) return;
      setPermission(Notification.permission);
      setSubscribed(Boolean(sub));
      // Save it again: the server may have dropped it (expired endpoint) or it may
      // belong to whoever was signed in here before. Saving is an upsert.
      if (sub && Notification.permission === "granted") void savePushSubscription(subscriptionInput(sub)).catch(() => {});
    });
    return () => {
      alive = false;
    };
  }, [support]);

  async function enable() {
    setBusy(true);
    setError(null);
    try {
      // First thing in the tap: iOS only allows the prompt right after a user gesture.
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== "granted") return;
      const registration = await registerServiceWorker();
      await navigator.serviceWorker.ready;
      const sub =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: keyBytes(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""),
        }));
      const saved = await savePushSubscription(subscriptionInput(sub));
      if (saved.error) throw new Error(saved.error);
      setSubscribed(true);
    } catch {
      setError("No se han podido activar los avisos en este dispositivo.");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      const sub = await currentSubscription();
      if (sub) {
        await deletePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setSubscribed(false);
    } finally {
      setBusy(false);
    }
  }

  if (support === "unknown") return <div className={`${card} h-28`} aria-hidden />;

  if (support === "ios-install") {
    return (
      <div className={card}>
        <p className="text-[15px] font-semibold text-ink">Instala WeDo para recibir avisos</p>
        <p className="text-[13px] text-ink-2">En iPhone, los avisos solo llegan con la app en la pantalla de inicio.</p>
        <ol className="flex flex-col gap-2 text-sm text-ink">
          <li className="flex items-center gap-2">
            <Share aria-hidden size={18} className="shrink-0 text-primary" />
            1. En Safari, toca Compartir.
          </li>
          <li className="flex items-center gap-2">
            <SquarePlus aria-hidden size={18} className="shrink-0 text-primary" />
            2. Elige «Añadir a pantalla de inicio».
          </li>
          <li className="flex items-center gap-2">
            <BellRing aria-hidden size={18} className="shrink-0 text-primary" />
            3. Abre WeDo desde el icono y vuelve aquí para activarlos.
          </li>
        </ol>
      </div>
    );
  }

  if (support === "unsupported") {
    return (
      <div className={card}>
        <p className="text-[15px] font-semibold text-ink">Este navegador no recibe avisos</p>
        <p className="text-[13px] text-ink-2">Los verás igualmente en la campana.</p>
      </div>
    );
  }

  if (permission === "denied") {
    return (
      <div className={card}>
        <p className="text-[15px] font-semibold text-ink">Has bloqueado los avisos de WeDo</p>
        <p className="text-[13px] text-ink-2">
          Para recibirlos, permítelos en los ajustes del navegador o del móvil y vuelve aquí.
        </p>
      </div>
    );
  }

  return (
    <div className={card}>
      <p className="text-[15px] font-semibold text-ink">
        {subscribed ? "Avisos activados en este dispositivo" : "Recibe los avisos en este dispositivo"}
      </p>
      <p className="text-[13px] text-ink-2">
        {subscribed
          ? "Te llegarán aunque no tengas WeDo abierto, según lo que elijas abajo."
          : "Para enterarte aunque no tengas WeDo abierto."}
      </p>
      {subscribed ? (
        <button
          type="button"
          onClick={disable}
          disabled={busy}
          className={`inline-flex h-11 items-center justify-center self-start rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-ink disabled:opacity-60 ${focusRing}`}
        >
          Desactivar
        </button>
      ) : (
        <button type="button" onClick={enable} disabled={busy || subscribed === null} className={`${primaryButtonBase} h-11 self-start text-sm`}>
          {busy ? "Activando…" : "Activar avisos"}
        </button>
      )}
      {error ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
