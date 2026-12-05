"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

/**
 * Bottom sheet on the native <dialog> (focus trap, Esc, backdrop). It opens
 * when mounted: render it conditionally and close it with `onClose`. Sheets
 * can be stacked (a picker over the task detail).
 */
export function Sheet({
  title,
  action,
  header,
  footer,
  tall = false,
  onClose,
  children,
}: {
  title: string;
  /** Optional control at the right of the title («Limpiar todo»). */
  action?: ReactNode;
  /** Replaces the default title row; `title` is then only the accessible name. */
  header?: ReactNode;
  footer?: ReactNode;
  /** Almost full height, on the page background (task detail). */
  tall?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    // Focus the sheet itself (not its first button, which would show a focus
    // ring and, on a text field, open the keyboard), unless a field asks for it.
    (dialog.querySelector<HTMLElement>("[data-autofocus]") ?? dialog).focus();
  }, []);

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-labelledby={header ? undefined : titleId}
      aria-label={header ? title : undefined}
      onClose={(e) => {
        // `close` bubbles in React: a picker closing over this sheet must not close it too.
        if (e.target === e.currentTarget) onClose();
      }}
      onClick={(e) => {
        // A click on the dialog box itself is a click on the backdrop.
        if (e.target === e.currentTarget) onClose();
      }}
      className={`fixed inset-x-0 top-auto bottom-0 m-0 mx-auto w-full max-w-md overflow-hidden rounded-t-sheet p-0 text-ink outline-none backdrop:bg-scrim ${
        tall ? "h-[95dvh] max-h-[95dvh] bg-bg" : "max-h-[90dvh] bg-surface"
      }`}
    >
      <div className={`flex flex-col ${tall ? "h-full" : "max-h-[90dvh]"}`}>
        <div aria-hidden className="mx-auto mt-3 h-1 w-9 shrink-0 rounded-full bg-border" />
        {header ?? (
          <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-2">
            <h2 id={titleId} className="text-[22px] font-bold text-title">
              {title}
            </h2>
            {action}
          </div>
        )}
        <div className="flex-1 overscroll-contain overflow-y-auto px-5 pb-4">{children}</div>
        {footer ? (
          <div className="flex gap-3 px-5 pt-2 pb-[max(env(safe-area-inset-bottom),20px)]">{footer}</div>
        ) : null}
      </div>
    </dialog>
  );
}
