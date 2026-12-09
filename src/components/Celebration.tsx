"use client";

import type { CSSProperties } from "react";
import { Star } from "lucide-react";
import { CATEGORY_DOT, type CategoryColor } from "@/lib/colors";

/** Decorative only: hidden from screen readers and off with reduced motion (globals.css). */

const BURST = 10;

/**
 * Bits flying out of a just-ticked check: dots in the task's category color
 * (or the primary) and a few amber stars. Centered on its positioned parent.
 */
export function Burst({ color }: { color: CategoryColor | null }) {
  const dot = color ? CATEGORY_DOT[color] : "bg-primary";
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0">
      {Array.from({ length: BURST }, (_, i) => {
        const angle = (i / BURST) * 2 * Math.PI + 0.3;
        const distance = i % 2 ? 26 : 34;
        const style = {
          "--dx": `${Math.round(Math.cos(angle) * distance)}px`,
          "--dy": `${Math.round(Math.sin(angle) * distance)}px`,
          "--spin": `${i * 40}deg`,
        } as CSSProperties;
        const star = i % 3 === 0;
        return (
          <span key={i} style={style} className="wd-burst absolute top-1/2 left-1/2">
            {star ? (
              <Star size={10} strokeWidth={2} className="fill-cat-amber-dot text-cat-amber-dot" />
            ) : (
              <span className={`block rounded-full ${i % 4 === 1 ? "size-1.5" : "size-2"} ${i % 2 ? dot : "bg-primary"}`} />
            )}
          </span>
        );
      })}
    </span>
  );
}

const CONFETTI_COLORS = [
  "bg-primary",
  "bg-cat-amber-dot",
  "bg-cat-teal-dot",
  "bg-cat-pink-dot",
  "bg-cat-indigo-dot",
  "bg-cat-lime-dot",
];

/** Confetti over the whole screen: the last pending task of mine is done. */
export function Confetti() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
      {Array.from({ length: 36 }, (_, i) => {
        // Deterministic spread (no Math.random: same on every render).
        const left = (i * 37) % 100;
        const style = {
          left: `${left}%`,
          "--dx": `${((i * 53) % 60) - 30}px`,
          "--spin": `${(i % 2 ? 1 : -1) * (360 + ((i * 47) % 360))}deg`,
          "--delay": `${(i * 29) % 400}ms`,
          "--duration": `${1500 + ((i * 71) % 700)}ms`,
        } as CSSProperties;
        return (
          <span
            key={i}
            style={style}
            className={`wd-confetti absolute top-0 block ${i % 3 ? "h-3 w-1.5 rounded-sm" : "size-2 rounded-full"} ${
              CONFETTI_COLORS[i % CONFETTI_COLORS.length]
            }`}
          />
        );
      })}
    </div>
  );
}
