"use client";

import { useId, type ReactNode } from "react";

/**
 * Anchored menu built on the native Popover API: light dismiss, Esc and top layer
 * for free. Renders its own trigger button. The id is unique per instance because
 * the client router keeps recently visited tabs mounted (each with its header).
 * Following a link inside closes it.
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
  // Keep the popover inside the centered app column on wide screens.
  const edge = "max(12px, calc(50vw - 224px + 12px))";

  return (
    <>
      <button type="button" popoverTarget={id} aria-label={triggerLabel} className={triggerClassName}>
        {trigger}
      </button>
      <div
        id={id}
        popover="auto"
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
        className={`fixed inset-auto m-0 rounded-[20px] text-ink shadow-[0_20px_50px_rgb(0_0_0/0.25)] backdrop:bg-scrim ${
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
