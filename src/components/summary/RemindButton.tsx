"use client";

import { useState, useTransition } from "react";
import { remindCategory } from "@/app/actions/tasks";
import { primaryButtonBase } from "@/components/ui";

/** Insight action: a reminder 1 day before for the pending tasks of a category. */
export function RemindButton({ label, categoryId, minutes }: { label: string; categoryId: string; minutes: number }) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<string | null>(null);

  if (result) {
    return (
      <p role="status" className="text-[13px] font-medium text-ink-2">
        {result}
      </p>
    );
  }
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const r = await remindCategory(categoryId, minutes);
          if (r.error) setResult(r.error);
          else setResult(r.count ? `Aviso de 1 día antes en ${r.count === 1 ? "1 tarea" : `${r.count} tareas`}.` : "Ya tenían aviso.");
        })
      }
      className={`${primaryButtonBase} h-11 self-start text-[13px]`}
    >
      {pending ? "Activando…" : label}
    </button>
  );
}
