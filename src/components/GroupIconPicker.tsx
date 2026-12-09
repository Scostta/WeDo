"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { GROUP_ICONS, GROUP_ICON_LABELS } from "@/lib/group-icons";
import { GroupBadge, GROUP_ICON_COMPONENTS } from "./GroupBadge";
import { Sheet } from "./Sheet";
import { focusRing } from "./ui";

/**
 * The small square next to the group's name: shows its icon and opens the
 * grid of icons («Sin icono» = its initial).
 */
export function GroupIconPicker({
  id,
  name,
  icon,
  onPick,
  disabled = false,
}: {
  id: string;
  name: string;
  icon: string;
  onPick: (icon: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const current = icon ? GROUP_ICON_LABELS[icon as keyof typeof GROUP_ICON_LABELS] : null;

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-label={`Icono del grupo: ${current ?? "inicial del nombre"}. Cambiar`}
        onClick={() => setOpen(true)}
        className={`relative shrink-0 rounded-2xl disabled:opacity-60 ${focusRing}`}
      >
        <GroupBadge id={id} name={name || "?"} icon={icon} size={48} />
        <span
          aria-hidden
          className="absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full border border-border bg-surface text-ink-2"
        >
          <Pencil size={11} strokeWidth={2.5} />
        </span>
      </button>
      {open ? (
        <Sheet title="Icono del grupo" onClose={() => setOpen(false)}>
          <ul className="grid grid-cols-5 gap-2 pt-1 pb-2">
            <li>
              <button
                type="button"
                aria-pressed={!icon}
                onClick={() => {
                  onPick("");
                  setOpen(false);
                }}
                className={`grid size-14 place-items-center rounded-2xl border-2 text-lg font-bold text-ink ${
                  !icon ? "border-primary bg-primary-tint-soft" : "border-transparent bg-bg"
                } ${focusRing}`}
              >
                <span aria-hidden>{(name.trim().charAt(0) || "A").toUpperCase()}</span>
                <span className="sr-only">Sin icono (la inicial)</span>
              </button>
            </li>
            {GROUP_ICONS.map((key) => {
              const Icon = GROUP_ICON_COMPONENTS[key];
              const on = icon === key;
              return (
                <li key={key}>
                  <button
                    type="button"
                    aria-pressed={on}
                    aria-label={GROUP_ICON_LABELS[key]}
                    onClick={() => {
                      onPick(key);
                      setOpen(false);
                    }}
                    className={`grid size-14 place-items-center rounded-2xl border-2 text-ink ${
                      on ? "border-primary bg-primary-tint-soft" : "border-transparent bg-bg"
                    } ${focusRing}`}
                  >
                    <Icon aria-hidden size={24} strokeWidth={2} />
                  </button>
                </li>
              );
            })}
          </ul>
        </Sheet>
      ) : null}
    </>
  );
}
