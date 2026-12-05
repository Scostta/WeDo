"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

const noSubscribe = () => () => {};
/** Safari before 17 (iOS 16) has no Popover API: there the panel is opened and closed with React state. */
const hasPopoverApi = () => "popover" in HTMLElement.prototype;

/**
 * Anchored menu built on the native Popover API: light dismiss, Esc and top layer
 * for free. Renders its own trigger button. The id is unique per instance because
 * the client router keeps recently visited tabs mounted (each with its header).
 * Following a link inside closes it. On browsers without the API (iOS 16) it
 * falls back to React state, and `hidePopover()` still works for the callers.
 */
export function Popover({
  label,
  side,
  top,
  triggerLabel,
  triggerClassName,
  trigger,
  panel = false,
  children,
}: {
  label: string;
  side: "left" | "right";
  /** Distance from the top of the screen (below the safe area), in px. */
  top: number;
  triggerLabel: string;
  triggerClassName: string;
  trigger: ReactNode;
  /** Wide, tall and without the arrow (the bell's «Avisos»). */
  panel?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  const native = useSyncExternalStore(noSubscribe, hasPopoverApi, () => true);
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  // Fallback only: give the panel the API its callers use, and close it with Esc.
  useEffect(() => {
    const panel = panelRef.current;
    if (native || !panel) return;
    Object.assign(panel, { hidePopover: () => setOpen(false) });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [native]);

  // Keep the popover inside the centered app column on wide screens.
  const edge = "max(12px, calc(50vw - 224px + 12px))";

  return (
    <>
      {native ? (
        <button type="button" popoverTarget={id} aria-label={triggerLabel} className={triggerClassName}>
          {trigger}
        </button>
      ) : (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          aria-label={triggerLabel}
          onClick={() => setOpen(!open)}
          className={triggerClassName}
        >
          {trigger}
        </button>
      )}
      {!native && open ? <div aria-hidden onClick={() => setOpen(false)} className="fixed inset-0 z-40 bg-scrim" /> : null}
      <div
        ref={panelRef}
        id={id}
        popover="auto"
        hidden={native ? undefined : !open}
        role="dialog"
        aria-label={label}
        onClick={(e) => {
          if ((e.target as Element).closest("a")) e.currentTarget.hidePopover();
        }}
        style={{
          top: `calc(env(safe-area-inset-top) + ${top}px)`,
          [side]: edge,
          ...(panel ? { maxHeight: `calc(100dvh - env(safe-area-inset-top) - ${top + 24}px)` } : {}),
        }}
        className={`fixed inset-auto m-0 rounded-[20px] ${native ? "" : "z-50"} text-ink shadow-[0_20px_50px_rgb(0_0_0/0.25)] backdrop:bg-scrim ${
          panel ? "w-[min(366px,calc(100vw-24px))] overflow-y-auto bg-bg p-4" : "w-[min(310px,calc(100vw-24px))] overflow-visible bg-surface p-2"
        }`}
      >
        {panel ? null : (
          <span
            aria-hidden
            className={`absolute -top-[7px] size-3.5 rotate-45 bg-surface ${side === "left" ? "left-6" : "right-6"}`}
          />
        )}
        <div className="relative flex flex-col">{children}</div>
      </div>
    </>
  );
}
