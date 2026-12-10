"use client";

import { useEffect, useRef, useState, useTransition, type ChangeEvent } from "react";
import { removePhoto, setPhoto } from "@/app/actions/profile";
import { Avatar } from "@/components/Avatar";
import { primaryButtonBase, textButtonClass } from "@/components/ui";
import { toProfilePhoto } from "@/lib/photo";

/**
 * Ajustes › «Tu foto»: one profile photo for all my groups, from the camera
 * or the gallery (the phone offers both for an image input). The browser
 * crops and shrinks it before it's sent; until it's saved, the new one shows.
 */
export function PhotoCard({ name, photo }: { name: string; photo: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const shown = preview ?? photo;

  // A local preview lives until the saved photo arrives (or it fails).
  useEffect(() => () => (preview ? URL.revokeObjectURL(preview) : undefined), [preview]);

  function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    start(async () => {
      let blob: Blob;
      try {
        blob = await toProfilePhoto(file);
      } catch {
        setError("No hemos podido leer esa imagen. Prueba con otra.");
        return;
      }
      setPreview(URL.createObjectURL(blob));
      const form = new FormData();
      form.append("photo", new File([blob], "foto.jpg", { type: "image/jpeg" }));
      const result = await setPhoto(form).catch(() => ({ error: "No se ha podido guardar la foto. Vuelve a probar." }));
      if (result.error) setError(result.error);
      setPreview(null);
    });
  }

  function remove() {
    setError(null);
    start(async () => {
      const result = await removePhoto().catch(() => ({ error: "No se ha podido quitar la foto. Vuelve a probar." }));
      if (result.error) setError(result.error);
    });
  }

  return (
    <div className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4">
      <div className="flex items-center gap-3">
        <Avatar name={name} photo={shown} size={48} me />
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="text-[15px] font-semibold text-ink">Tu foto</p>
          <p className="text-[13px] text-ink-2">La ven en todos tus grupos, en lugar de tu inicial.</p>
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        aria-label="Elegir una foto"
        tabIndex={-1}
        className="sr-only"
        onChange={pick}
      />
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={pending}
          className={`${primaryButtonBase} h-11 text-sm`}
        >
          {pending ? "Guardando…" : photo ? "Cambiar foto" : "Poner foto"}
        </button>
        {photo && !pending ? (
          <button type="button" onClick={remove} className={textButtonClass}>
            Quitar
          </button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
