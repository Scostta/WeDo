"use client";

import { useState } from "react";
import { Check, Copy, Mail, MessageCircle, QrCode, Share2 } from "lucide-react";
import type { ShareInfo } from "@/app/actions/groups";
import { focusRing, primaryButtonClass } from "./ui";

type ShareResult = "shared" | "copied" | "cancelled" | "failed";

/** What goes with the link in WhatsApp, an email… */
export function inviteText(groupName: string) {
  return `Únete a «${groupName}» en WeDo para repartirnos las tareas. Elige tu nombre aquí:`;
}

/**
 * The phone's own share sheet (WhatsApp, Gmail, Telegram…). Where there is
 * none (most desktops), the link is copied instead.
 */
export async function shareLink(title: string, text: string, url: string): Promise<ShareResult> {
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return "shared";
    } catch (error) {
      // Closing the share sheet is not an error. Not allowed: fall back to copying.
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
    }
  }
  return copy(`${text} ${url}`);
}

async function copy(text: string): Promise<ShareResult> {
  try {
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch {
    return "failed";
  }
}

export function shareInvite(groupName: string, url: string) {
  return shareLink(`Únete a ${groupName}`, inviteText(groupName), url);
}

const smallButton = `flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-xl border border-border bg-surface px-2 py-2 text-xs font-semibold text-ink hover:bg-segment ${focusRing}`;

/** A QR code made on the server (SVG from the `qrcode` package, from our own URL). */
export function QrImage({ svg, label, size = 220 }: { svg: string; label: string; size?: number }) {
  return (
    <div
      role="img"
      aria-label={label}
      style={{ width: size, height: size }}
      className="mx-auto rounded-xl bg-white p-2 [&_svg]:size-full"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

/**
 * Invite to a group: the share sheet, WhatsApp, email, copy the link, and the
 * QR to scan from a phone next to you.
 */
export function ShareGroup({ share, qrOpen = false }: { share: ShareInfo; qrOpen?: boolean }) {
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(qrOpen);
  const text = inviteText(share.name);

  function flashCopied(result: ShareResult) {
    if (result !== "copied") return;
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  return (
    <section aria-labelledby="share-title" className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4">
      <div className="flex flex-col gap-0.5">
        <h2 id="share-title" className="text-[15px] font-semibold text-title">
          Invita a los demás
        </h2>
        <p className="text-[13px] text-ink-2">Con el enlace, cada uno elige su nombre y entra. Sin cuentas ni correos.</p>
      </div>

      {showQr ? <QrImage svg={share.qr} label={`Código QR para unirse a ${share.name}`} /> : null}
      <p className="truncate rounded-xl bg-bg px-3 py-2.5 text-center text-sm font-medium text-ink-2">
        {share.url.replace(/^https?:\/\//, "")}
      </p>

      <button
        type="button"
        onClick={async () => flashCopied(await shareInvite(share.name, share.url))}
        className={`${primaryButtonClass} gap-2`}
      >
        <Share2 aria-hidden size={18} strokeWidth={2} />
        Compartir enlace
      </button>
      <div className="flex gap-2">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(`${text} ${share.url}`)}`}
          target="_blank"
          rel="noopener noreferrer"
          className={smallButton}
        >
          <MessageCircle aria-hidden size={20} strokeWidth={2} />
          WhatsApp
        </a>
        <a
          href={`mailto:?subject=${encodeURIComponent(`Únete a ${share.name} en WeDo`)}&body=${encodeURIComponent(`${text}\n\n${share.url}`)}`}
          className={smallButton}
        >
          <Mail aria-hidden size={20} strokeWidth={2} />
          Email
        </a>
        <button type="button" onClick={async () => flashCopied(await copy(share.url))} className={smallButton}>
          {copied ? <Check aria-hidden size={20} strokeWidth={2.5} /> : <Copy aria-hidden size={20} strokeWidth={2} />}
          {copied ? "Copiado" : "Copiar"}
        </button>
        {qrOpen ? null : (
          <button type="button" aria-pressed={showQr} onClick={() => setShowQr((v) => !v)} className={smallButton}>
            <QrCode aria-hidden size={20} strokeWidth={2} />
            QR
          </button>
        )}
      </div>
      <p aria-live="polite" className="sr-only">
        {copied ? "Enlace copiado" : ""}
      </p>
    </section>
  );
}
