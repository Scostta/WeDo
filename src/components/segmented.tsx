import Link from "next/link";
import { focusRing } from "./ui";

export const segmentGroupClass = "grid flex-1 auto-cols-fr grid-flow-col gap-1 rounded-xl bg-segment p-1";

export function segmentClass(selected: boolean) {
  return `inline-flex min-h-11 items-center justify-center rounded-[9px] px-3 text-sm ${
    selected ? "bg-surface font-semibold text-ink shadow-sm" : "font-medium text-ink-2"
  } ${focusRing}`;
}

/** Segmented control whose state lives in the URL (e.g. Miembros/Categorías). */
export function SegmentedLinks({
  label,
  options,
  selected,
}: {
  label: string;
  options: readonly { href: string; label: string; value: string }[];
  selected: string;
}) {
  return (
    <nav aria-label={label} className={segmentGroupClass}>
      {options.map((o) => (
        <Link
          key={o.value}
          href={o.href}
          replace
          scroll={false}
          aria-current={o.value === selected ? "page" : undefined}
          className={segmentClass(o.value === selected)}
        >
          {o.label}
        </Link>
      ))}
    </nav>
  );
}
