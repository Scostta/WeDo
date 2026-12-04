"use client";

import { useEffect, useSyncExternalStore } from "react";
import { WifiOff } from "lucide-react";
import { registerServiceWorker } from "@/lib/sw";

const subscribe = (notify: () => void) => {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
};

/**
 * Registers the service worker (offline read-only + push) and shows a banner
 * while there's no connection: pages are the last copy seen, edits won't save.
 */
export function AppRuntime() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") void registerServiceWorker();
  }, []);

  if (online) return null;
  return (
    <p
      role="status"
      className="fixed inset-x-0 top-[calc(env(safe-area-inset-top)+8px)] z-40 mx-auto flex w-fit max-w-[calc(100%-40px)] items-center gap-2 rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-white shadow-lg"
    >
      <WifiOff aria-hidden size={16} />
      Sin conexión · solo puedes consultar
    </p>
  );
}
