"use client";

import Link from "next/link";
import { useTransition } from "react";
import { Check, ChevronDown, LogIn, Plus } from "lucide-react";
import { switchGroup } from "@/app/actions/groups";
import { CATEGORY_CHIP, groupColor } from "@/lib/colors";
import type { MyGroup } from "@/lib/groups";
import { Popover } from "./Popover";
import { focusRing, menuItemClass } from "./ui";

function meta(g: MyGroup) {
  const members = `${g.memberCount} ${g.memberCount === 1 ? "miembro" : "miembros"}`;
  const pending = `${g.pendingCount} ${g.pendingCount === 1 ? "pendiente" : "pendientes"}`;
  return `${members} · ${pending}`;
}

/** «Casa ▾» in the header and the «Tus grupos» popover it opens. */
export function GroupSwitcher({ groups, activeId }: { groups: MyGroup[]; activeId: string }) {
  const [pending, startTransition] = useTransition();
  const active = groups.find((g) => g.id === activeId);

  function pick(id: string, button: HTMLElement) {
    const popover = button.closest<HTMLElement>("[popover]");
    startTransition(async () => {
      if (id !== activeId) await switchGroup(id);
      popover?.hidePopover();
    });
  }

  return (
    <Popover
      label="Tus grupos"
      side="left"
      top={52}
      triggerLabel={`Cambiar de grupo. Grupo actual: ${active?.name ?? ""}`}
      triggerClassName={`-my-2 -ml-2 inline-flex h-11 max-w-full items-center gap-1 self-start rounded-lg px-2 text-[13px] font-semibold text-ink-2 hover:text-ink ${focusRing}`}
      trigger={
        <>
          <span className="truncate">{active?.name}</span>
          <ChevronDown aria-hidden size={16} strokeWidth={2} />
        </>
      }
    >
      <h2 className="px-2.5 pt-2 pb-1.5 text-xs font-semibold tracking-[0.4px] text-ink-2">TUS GRUPOS</h2>
      <ul aria-busy={pending}>
        {groups.map((g) => {
          const on = g.id === activeId;
          return (
            <li key={g.id}>
              <button
                type="button"
                aria-pressed={on}
                onClick={(e) => pick(g.id, e.currentTarget)}
                className={`flex min-h-14 w-full items-center gap-3 rounded-xl px-2.5 py-1.5 text-left ${
                  on ? "bg-primary-tint-soft" : "hover:bg-primary-tint-soft"
                } ${focusRing}`}
              >
                <span
                  aria-hidden
                  className={`grid size-10 shrink-0 place-items-center rounded-xl text-[17px] font-bold ${CATEGORY_CHIP[groupColor(g.id)]}`}
                >
                  {g.name.charAt(0).toUpperCase()}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate text-[15px] font-semibold">{g.name}</span>
                  <span className="text-xs text-ink-2">{meta(g)}</span>
                </span>
                {on ? <Check aria-hidden size={18} strokeWidth={2.5} className="text-primary" /> : null}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mx-1.5 my-1 h-px bg-divider" />
      <Link href="/empezar" className={menuItemClass}>
        <Plus aria-hidden size={18} strokeWidth={2} />
        Crear grupo
      </Link>
      <Link href="/empezar?modo=unirme" className={menuItemClass}>
        <LogIn aria-hidden size={18} strokeWidth={2} />
        Unirme con un código
      </Link>
    </Popover>
  );
}
