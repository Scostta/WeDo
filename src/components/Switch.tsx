"use client";

import { focusRing } from "./ui";

/** On/off switch (role="switch", never a native checkbox). The whole row is the touch target. */
export function Switch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-xl text-left text-[15px] font-medium text-ink ${focusRing}`}
    >
      {label}
      <span
        aria-hidden
        className={`relative h-[26px] w-11 shrink-0 rounded-full transition-colors ${checked ? "bg-primary" : "bg-border"}`}
      >
        <span
          className={`absolute top-[3px] size-5 rounded-full bg-surface shadow transition-[left] ${checked ? "left-[21px]" : "left-[3px]"}`}
        />
      </span>
    </button>
  );
}
