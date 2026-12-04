import type { Metadata } from "next";
import { BrandPage } from "@/components/BrandPage";

export const metadata: Metadata = { title: "Sin conexión" };

/** Shown by the service worker when there's no network and no saved copy of the page. */
export default function OfflinePage() {
  return (
    <BrandPage title="Sin conexión" subtitle="Esta pantalla aún no estaba guardada en el móvil.">
      <p className="text-[15px] text-ink-2">
        Abre WeDo con conexión al menos una vez y podrás consultar tus tareas aunque te quedes sin red. Cuando vuelva
        la conexión, se actualiza solo.
      </p>
    </BrandPage>
  );
}
