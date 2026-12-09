"use client";

import Link from "next/link";
import { useState, useTransition, type ReactNode } from "react";
import { Check, Plus } from "lucide-react";
import { saveCategories } from "@/app/actions/categories";
import { shareInvite } from "@/components/ShareGroup";
import { focusRing, primaryButtonBase, textButtonBase } from "@/components/ui";
import type { CategoryColor } from "@/lib/colors";
import { inviteUrl } from "@/lib/links";
import { useGroupId } from "@/lib/use-group";
import { groupPath } from "@/lib/group-path";

const SUGGESTED: { name: string; color: CategoryColor }[] = [
  { name: "Casa", color: "teal" },
  { name: "Compra", color: "amber" },
  { name: "Papeleo", color: "indigo" },
  { name: "Planes", color: "pink" },
];

function Step({ n, done, title, children }: { n: number; done: boolean; title: string; children?: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span
        aria-hidden
        className={`grid size-7 shrink-0 place-items-center rounded-full text-[13px] font-semibold ${
          done ? "bg-primary text-white" : "bg-primary-tint text-primary"
        }`}
      >
        {done ? <Check size={16} strokeWidth={3} /> : n}
      </span>
      <div className="flex flex-1 flex-col gap-1.5 pt-0.5">
        <p className={`text-[15px] font-semibold ${done ? "text-ink-2 line-through" : "text-ink"}`}>
          {title}
          {done ? <span className="sr-only"> (hecho)</span> : null}
        </p>
        {done ? null : children}
      </div>
    </li>
  );
}

/** A brand-new group: invite people, set up categories, add the first task. */
export function WelcomeCard({
  groupName,
  inviteCode,
  hasMembers,
  hasCategories,
}: {
  groupName: string;
  inviteCode: string;
  hasMembers: boolean;
  hasCategories: boolean;
}) {
  const groupId = useGroupId();
  const [copied, setCopied] = useState(false);
  const [saving, startSaving] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <section aria-labelledby="welcome-title" className="flex flex-col gap-4 rounded-card border border-border bg-surface p-4">
      <div className="flex flex-col gap-1">
        <h2 id="welcome-title" className="text-lg font-bold text-title">
          Te damos la bienvenida a {groupName}
        </h2>
        <p className="text-sm text-ink-2">Tres pasos y el grupo está listo.</p>
      </div>
      <ol className="flex flex-col gap-4">
        <Step n={1} done={hasMembers} title="Invita a tu gente">
          <button
            type="button"
            onClick={async () => {
              if ((await shareInvite(groupName, inviteUrl(window.location.origin, inviteCode))) === "copied") setCopied(true);
            }}
            className={`${primaryButtonBase} h-11 self-start text-sm`}
          >
            {copied ? "Enlace copiado" : "Compartir invitación"}
          </button>
        </Step>
        <Step n={2} done={hasCategories} title="Ordena las tareas por categorías">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                startSaving(async () => {
                  setError(null);
                  const result = await saveCategories(groupId, SUGGESTED).catch(() => ({ error: "No se han podido crear. Vuelve a probar." }));
                  if (result.error) setError(result.error);
                })
              }
              className={`inline-flex h-11 items-center rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-ink disabled:opacity-60 ${focusRing}`}
            >
              {saving ? "Creando…" : "Usar las sugeridas"}
            </button>
            <Link href={groupPath(groupId, "/grupo?vista=categorias")} className={`${textButtonBase} px-2 text-sm`}>
              Elegir las mías
            </Link>
          </div>
          <p className="text-xs text-ink-2">Sugeridas: {SUGGESTED.map((c) => c.name).join(", ")}.</p>
          {error ? (
            <p role="alert" className="text-sm font-medium text-danger">
              {error}
            </p>
          ) : null}
        </Step>
        <Step n={3} done={false} title="Añade la primera tarea">
          <p className="text-sm leading-relaxed text-ink-2">
            Toca{" "}
            <span aria-hidden className="inline-grid size-5 place-items-center rounded-full bg-primary align-[-4px] text-white">
              <Plus size={12} strokeWidth={3} />
            </span>
            <span className="sr-only">el botón «Añadir tarea»</span> abajo, o mantenlo pulsado para dictarla.
          </p>
        </Step>
      </ol>
    </section>
  );
}
