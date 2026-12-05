"use client";

import "./globals.css";
import { ErrorScreen } from "@/components/ErrorScreen";

/** Errors in the root layout itself: it replaces the whole document. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="es">
      <body>
        <ErrorScreen error={error} retry={retry} />
      </body>
    </html>
  );
}
