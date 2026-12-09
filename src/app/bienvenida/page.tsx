import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { AccessCodeForm } from "@/components/AccessCodeForm";
import { BrandPage } from "@/components/BrandPage";
import { focusRing, primaryButtonClass } from "@/components/ui";

export const metadata: Metadata = { title: "Bienvenida" };

/** For whoever arrives without a session: create a group, or come in with a link or a code. */
export default function BienvenidaPage() {
  return (
    <BrandPage
      title="Repartid las tareas sin líos"
      subtitle="Crea un grupo para tu casa, tu familia o un viaje, añade a tu gente y compártelo por WhatsApp. Sin cuentas ni contraseñas."
    >
      <div className="flex flex-col gap-6">
        <Link href="/grupos/nuevo" className={primaryButtonClass}>
          Crear un grupo
        </Link>
        <p className="rounded-card border border-border bg-surface p-4 text-sm text-ink-2">
          <strong className="font-semibold text-ink">¿Te han invitado?</strong> Abre el enlace que te pasaron o escanea su
          código QR, y elige tu nombre.
        </p>
        <details className="group rounded-card border border-border bg-surface">
          <summary
            className={`flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-card px-4 text-[15px] font-semibold text-ink ${focusRing}`}
          >
            Ya uso WeDo en otro dispositivo
            <ChevronDown aria-hidden size={18} className="transition-transform group-open:rotate-180" />
          </summary>
          <div className="flex flex-col gap-3 px-4 pb-4">
            <p className="text-sm text-ink-2">
              En el otro dispositivo, abre Ajustes › «Abrir en otro dispositivo» y escribe aquí el código.
            </p>
            <AccessCodeForm />
          </div>
        </details>
      </div>
    </BrandPage>
  );
}
