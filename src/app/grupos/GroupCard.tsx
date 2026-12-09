"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import { GroupBadge } from "@/components/GroupBadge";
import { GroupSettingsSheet } from "@/components/GroupSettings";
import { focusRing } from "@/components/ui";
import type { MyGroup } from "@/lib/groups";

const LONG_PRESS_MS = 500;
const MOVE_TOLERANCE = 10;

function meta(g: MyGroup) {
  const members = `${g.memberCount} ${g.memberCount === 1 ? "persona" : "personas"}`;
  const pending = `${g.pendingCount} ${g.pendingCount === 1 ? "pendiente" : "pendientes"}`;
  return `${members} · ${pending}`;
}

/**
 * A group in the list: a tap opens it; press and hold (or right click) opens
 * its settings, as in Tricount. The same settings are in Grupo › ⚙ for whoever
 * can't press and hold.
 */
export function GroupCard({ group }: { group: MyGroup }) {
  const [settings, setSettings] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const start = useRef<{ x: number; y: number } | null>(null);
  const held = useRef(false);

  function cancel() {
    clearTimeout(timer.current);
    start.current = null;
  }

  return (
    <>
      <Link
        href={`/${group.id}/tareas`}
        aria-describedby="group-card-hint"
        onPointerDown={(e) => {
          held.current = false;
          start.current = { x: e.clientX, y: e.clientY };
          clearTimeout(timer.current);
          timer.current = setTimeout(() => {
            held.current = true;
            navigator.vibrate?.(10);
            setSettings(true);
          }, LONG_PRESS_MS);
        }}
        onPointerMove={(e) => {
          const s = start.current;
          // Scrolling the list isn't a long press.
          if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > MOVE_TOLERANCE) cancel();
        }}
        onPointerUp={cancel}
        onPointerCancel={cancel}
        onPointerLeave={cancel}
        onClick={(e) => {
          if (held.current) {
            e.preventDefault();
            held.current = false;
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          cancel();
          setSettings(true);
        }}
        className={`flex min-h-20 items-center gap-3.5 rounded-card border border-border bg-surface p-3.5 select-none [-webkit-touch-callout:none] hover:bg-primary-tint-soft ${focusRing}`}
      >
        <GroupBadge id={group.id} name={group.name} icon={group.icon} size={48} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-[17px] font-semibold text-ink">{group.name}</span>
          <span className="text-[13px] text-ink-2">{meta(group)}</span>
          <span className="truncate text-xs text-ink-2">Tú: {group.displayName}</span>
        </span>
        <ChevronRight aria-hidden size={20} className="text-ink-2" />
      </Link>
      {settings ? (
        <GroupSettingsSheet
          group={{ id: group.id, name: group.name, icon: group.icon, role: group.role }}
          onClose={() => setSettings(false)}
        />
      ) : null}
    </>
  );
}
