"use client";

import { useState, useTransition } from "react";
import { disconnectApp } from "@/app/actions/connections";
import { textButtonClass } from "@/components/ui";

/** «Desconectar» an app; a second tap confirms (no browser dialogs). */
export function DisconnectButton({ id, name }: { id: string; name: string }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function onClick() {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    setError(null);
    start(async () => {
      const result = await disconnectApp(id);
      if (result.error) {
        setError(result.error);
        setConfirming(false);
      }
    });
  }

  return (
    <div className="flex shrink-0 flex-col items-end">
      <button
        type="button"
        onClick={onClick}
        disabled={pending}
        aria-label={confirming ? `¿Seguro? Desconectar ${name}` : `Desconectar ${name}`}
        className={`${textButtonClass} ${confirming ? "text-danger hover:text-danger" : ""}`}
      >
        {confirming ? "¿Seguro?" : "Desconectar"}
      </button>
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
