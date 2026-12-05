"use client";

import { useState } from "react";
import { primaryButtonBase } from "./ui";

/**
 * Shares the group's invite link (opens /empezar with the code filled in).
 * Returns "copied" when the share sheet isn't available and it was copied instead;
 * "cancelled" when the person closed the share sheet; "failed" when nothing worked.
 */
export async function shareInvite(
  groupName: string,
  code: string,
): Promise<"shared" | "copied" | "cancelled" | "failed"> {
  const url = `${window.location.origin}/empezar?modo=unirme&codigo=${encodeURIComponent(code)}`;
  const text = `Únete a «${groupName}» en WeDo con el código ${code}`;
  if (navigator.share) {
    try {
      await navigator.share({ title: `Únete a ${groupName}`, text, url });
      return "shared";
    } catch (error) {
      // Closing the share sheet is not an error. Not allowed: fall back to copying.
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
    }
  }
  try {
    await navigator.clipboard.writeText(`${text}: ${url}`);
    return "copied";
  } catch {
    return "failed";
  }
}

/** Grupo › Miembros: the code and «Compartir». */
export function InviteCard({ groupName, code }: { groupName: string; code: string }) {
  const [copied, setCopied] = useState(false);

  async function share() {
    if ((await shareInvite(groupName, code)) === "copied") {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  }

  return (
    <section
      aria-labelledby="invite-title"
      className="flex flex-col gap-3 rounded-card border-[1.5px] border-dashed border-border bg-surface p-4"
    >
      <div className="flex flex-col gap-0.5">
        <h2 id="invite-title" className="text-[15px] font-semibold">
          Invitar a alguien
        </h2>
        <p className="text-[13px] text-ink-2">Comparte el enlace o el código del grupo</p>
      </div>
      <div className="flex gap-2">
        <span
          aria-label={`Código del grupo: ${code}`}
          className="grid h-11 min-w-0 flex-1 place-items-center rounded-xl bg-bg text-lg font-bold tracking-[3px] whitespace-nowrap"
        >
          {code}
        </span>
        <button type="button" onClick={share} className={`${primaryButtonBase} h-11 text-sm`}>
          {copied ? "Copiado" : "Compartir"}
        </button>
      </div>
      <p aria-live="polite" className="sr-only">
        {copied ? "Enlace copiado" : ""}
      </p>
    </section>
  );
}
