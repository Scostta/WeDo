"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, ChartColumn, ListChecks, Plus, Users, type LucideIcon } from "lucide-react";
import { TABS, isActive } from "@/lib/nav";

const ICONS: Record<(typeof TABS)[number]["href"], LucideIcon> = {
  "/tareas": ListChecks,
  "/timeline": CalendarDays,
  "/resumen": ChartColumn,
  "/grupo": Users,
};

export function BottomNav() {
  const pathname = usePathname();
  const [tareas, timeline, resumen, grupo] = TABS;

  function tabLink(tab: (typeof TABS)[number]) {
    const Icon = ICONS[tab.href];
    const active = isActive(pathname, tab.href);
    return (
      <li>
        <Link
          href={tab.href}
          aria-current={active ? "page" : undefined}
          className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            active ? "text-primary" : "text-ink-2"
          }`}
        >
          <Icon aria-hidden size={22} strokeWidth={active ? 2.25 : 1.75} />
          {tab.label}
        </Link>
      </li>
    );
  }

  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5 items-center">
        {tabLink(tareas)}
        {tabLink(timeline)}
        <li className="flex justify-center">
          {/* Opens the quick-add sheet in phase 4. */}
          <button
            type="button"
            aria-label="Nueva tarea"
            className="-mt-6 grid size-14 place-items-center rounded-full bg-primary text-white shadow-lg shadow-primary/30 hover:bg-primary-strong active:bg-primary-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Plus aria-hidden size={28} strokeWidth={2.25} />
          </button>
        </li>
        {tabLink(resumen)}
        {tabLink(grupo)}
      </ul>
    </nav>
  );
}
