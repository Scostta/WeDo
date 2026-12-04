"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

/**
 * Bottom sheet on the native <dialog> (focus trap, Esc, backdrop). It opens
 * when mounted: render it conditionally and close it with `onClose`.
 */
export function Sheet({
  title,
  action,
  footer,
  onClose,
  children,
}: {
  title: string;
  /** Optional control at the right of the title («Limpiar todo»). */
  action?: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        // A click on the dialog box itself is a click on the backdrop.
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-x-0 top-auto bottom-0 m-0 mx-auto max-h-[90dvh] w-full max-w-md overflow-hidden rounded-t-sheet bg-surface p-0 text-ink backdrop:bg-scrim"
    >
      <div className="flex max-h-[90dvh] flex-col">
        <div aria-hidden className="mx-auto mt-3 h-1 w-9 shrink-0 rounded-full bg-border" />
        <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-2">
          <h2 id={titleId} className="text-[22px] font-bold text-title">
            {title}
          </h2>
          {action}
        </div>
        <div className="flex-1 overflow-y-auto px-5 pb-4">{children}</div>
        {footer ? (
          <div className="flex gap-3 px-5 pt-2 pb-[max(env(safe-area-inset-bottom),20px)]">{footer}</div>
        ) : null}
      </div>
    </dialog>
  );
}
