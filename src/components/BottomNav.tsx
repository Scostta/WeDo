"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChartLine, Plus, SquareCheckBig, Users, type LucideProps } from "lucide-react";
import { groupPath } from "@/lib/group-path";
import { TABS, isActive } from "@/lib/nav";
import { useGroupId } from "@/lib/use-group";
import { useSpeechSupported } from "@/lib/speech";
import { QuickAddSheet } from "./quick-add/QuickAddSheet";
import { focusRing } from "./ui";

/** Timeline icon from the design (staggered bars); no exact Lucide match. */
function TimelineIcon(props: LucideProps) {
  return (
    <svg viewBox="0 0 24 24" width={props.size} height={props.size} fill="none" stroke="currentColor"
      strokeWidth={props.strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 6h10" />
      <path d="M8 12h12" />
      <path d="M4 18h8" />
    </svg>
  );
}

const ICONS = {
  "/tareas": SquareCheckBig,
  "/timeline": TimelineIcon,
  "/resumen": ChartLine,
  "/grupo": Users,
} satisfies Record<(typeof TABS)[number]["href"], unknown>;

const LONG_PRESS_MS = 400;

export function BottomNav() {
  const pathname = usePathname();
  const groupId = useGroupId();
  const voice = useSpeechSupported();
  const [quickAdd, setQuickAdd] = useState<{ voice: boolean } | null>(null);
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const longPressed = useRef(false);

  // Marks the page as interactive (used by the e2e tests before dragging or tapping).
  useEffect(() => {
    document.documentElement.dataset.hydrated = "true";
  }, []);

  // Tap: type the task. Press and hold: dictate while holding (if voice works here).
  function onPointerDown() {
    longPressed.current = false;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      longPressed.current = true;
      setHolding(true);
      setQuickAdd({ voice });
    }, LONG_PRESS_MS);
    // The sheet covers the button once open, so listen for the release on the window.
    const release = () => {
      clearTimeout(timer.current);
      setHolding(false);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
    };
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
  }
  const [tareas, timeline, resumen, grupo] = TABS;

  function tabLink(tab: (typeof TABS)[number]) {
    const Icon = ICONS[tab.href];
    const href = groupPath(groupId, tab.href);
    const active = isActive(pathname, href);
    return (
      <li className="flex justify-center">
        {/* replace: «back» leaves the group (to the list of groups) instead of going through the tabs. */}
        <Link
          href={href}
          replace
          aria-current={active ? "page" : undefined}
          className={`flex min-h-12 w-16 flex-col items-center justify-end gap-[3px] rounded-xl text-[11px] ${
            active ? "font-semibold text-primary" : "font-medium text-ink-2"
          } ${focusRing}`}
        >
          <Icon aria-hidden size={22} strokeWidth={2} />
          {tab.label}
        </Link>
      </li>
    );
  }

  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface px-3 pt-2 pb-[max(env(safe-area-inset-bottom),12px)]"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5 items-end">
        {tabLink(tareas)}
        {tabLink(timeline)}
        <li className="flex justify-center">
          <button
            type="button"
            aria-label={voice ? "Añadir tarea (mantén pulsado para dictar)" : "Añadir tarea"}
            onPointerDown={onPointerDown}
            onContextMenu={(e) => e.preventDefault()}
            onClick={() => {
              if (longPressed.current) {
                longPressed.current = false;
                return;
              }
              setQuickAdd({ voice: false });
            }}
            className={`-mt-[30px] grid size-16 place-items-center rounded-full bg-primary text-white shadow-[0_8px_20px_rgb(116_53_220/0.35)] select-none [-webkit-touch-callout:none] hover:bg-primary-strong active:bg-primary-strong ${focusRing}`}
          >
            <Plus aria-hidden size={28} strokeWidth={2.5} />
          </button>
        </li>
        {tabLink(resumen)}
        {tabLink(grupo)}
      </ul>
      {quickAdd ? <QuickAddSheet voice={quickAdd.voice} holding={holding} onClose={() => setQuickAdd(null)} /> : null}
    </nav>
  );
}
