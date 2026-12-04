// Shared Tailwind class strings. Each one leaves size/color slots that callers
// may need to change out of the base, so classes never fight each other.

export const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

export const labelClass = "text-sm font-semibold text-ink";

/** Text input without font size; 16px minimum so iOS doesn't zoom in. */
export const inputBase =
  "h-12 w-full rounded-xl border border-border bg-surface px-4 text-ink placeholder:text-ink-3 focus:border-primary focus:outline-2 focus:outline-primary-tint";
export const inputClass = `${inputBase} text-base`;

/** Primary button without width/height/font size. */
export const primaryButtonBase = `inline-flex items-center justify-center rounded-xl bg-primary px-4 font-semibold whitespace-nowrap text-white hover:bg-primary-strong active:bg-primary-strong disabled:opacity-60 ${focusRing}`;
export const primaryButtonClass = `${primaryButtonBase} h-12 w-full text-[15px]`;

export const textButtonClass = `inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-semibold text-primary hover:text-primary-strong ${focusRing}`;

const menuItemBase = `flex min-h-12 w-full items-center gap-3 rounded-xl px-2.5 text-left text-[15px] font-medium ${focusRing}`;
export const menuItemClass = `${menuItemBase} text-ink hover:bg-primary-tint-soft`;
export const dangerMenuItemClass = `${menuItemBase} text-danger hover:bg-danger-bg`;
