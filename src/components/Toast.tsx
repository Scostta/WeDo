"use client";

import { useEffect, useState, type ReactNode } from "react";

/** A message that clears itself after a few seconds (save errors and the like). */
export function useFlash(ms = 4000): [string | null, (message: string | null) => void] {
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), ms);
    return () => clearTimeout(timer);
  }, [message, ms]);
  return [message, setMessage];
}

/**
 * Floating message, announced to screen readers (role="status" stays in the
 * DOM so the change is read). `aboveNav`: clear of the bottom bar.
 */
export function Toast({ message, icon, aboveNav = true }: { message: string | null; icon?: ReactNode; aboveNav?: boolean }) {
  return (
    <p
      role="status"
      className={`fixed inset-x-0 z-30 mx-auto flex w-fit max-w-[calc(100%-40px)] items-center gap-2 rounded-xl bg-ink px-4 py-3 text-sm font-medium text-white shadow-lg ${
        aboveNav ? "bottom-[calc(max(env(safe-area-inset-bottom),12px)+84px)]" : "bottom-6"
      } ${message ? "" : "sr-only"}`}
    >
      {message && icon ? icon : null}
      {message}
    </p>
  );
}
