"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChartLine, Plus, SquareCheckBig, Users, type LucideProps } from "lucide-react";
import { TABS, isActive } from "@/lib/nav";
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

export function BottomNav() {
  const pathname = usePathname();
  const [tareas, timeline, resumen, grupo] = TABS;

  function tabLink(tab: (typeof TABS)[number]) {
    const Icon = ICONS[tab.href];
    const active = isActive(pathname, tab.href);
    return (
      <li className="flex justify-center">
        <Link
          href={tab.href}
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
          {/* Opens the quick-add sheet in phase 4 (long press: dictation). */}
          <button
            type="button"
            aria-label="Añadir tarea"
            className={`-mt-[30px] grid size-16 place-items-center rounded-full bg-primary text-white shadow-[0_8px_20px_rgb(116_53_220/0.35)] hover:bg-primary-strong active:bg-primary-strong ${focusRing}`}
          >
            <Plus aria-hidden size={28} strokeWidth={2.5} />
          </button>
        </li>
        {tabLink(resumen)}
        {tabLink(grupo)}
      </ul>
    </nav>
  );
}
