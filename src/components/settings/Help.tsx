import { ChevronDown } from "lucide-react";
import { focusRing, sheetLabelClass } from "@/components/ui";

const QUESTIONS: { q: string; a: string }[] = [
  {
    q: "¿Cómo instalo WeDo en el móvil?",
    a: "En iPhone, abre WeDo en Safari, toca Compartir y elige «Añadir a pantalla de inicio». En Android, en Chrome toca el menú ⋮ y «Instalar aplicación». En iPhone la app instalada no comparte la sesión de Safari: en Safari, ve a Ajustes › «Abrir en otro dispositivo» y escribe ese código en la app.",
  },
  {
    q: "¿Puedo añadir tareas hablando?",
    a: "Sí: mantén pulsado el botón + y di la tarea («Que Marcos baje la basura mañana a las nueve»). Al soltar, revisa lo que ha entendido y toca «Crear tarea». Si tu móvil no deja dictar, el micro no aparece y puedes escribirla.",
  },
  {
    q: "¿Cómo cambio una tarea de categoría o de día?",
    a: "Mantén pulsada la tarea y arrástrala a otra categoría (en Tareas) o a otro día (en Timeline › Semana). También puedes abrirla y usar «Mover a…» o «Cuándo».",
  },
  {
    q: "¿Cómo invito a alguien?",
    a: "En Grupo › Miembros, añádele como participante y toca «Compartir enlace» (o WhatsApp, Email, o enséñale el QR). Al abrirlo, elige su nombre y entra, sin cuenta ni correo.",
  },
  {
    q: "No me llegan los avisos",
    a: "Arriba en Ajustes, toca «Activar avisos» y acepta el permiso. En iPhone solo funcionan con WeDo instalada. Revisa también el horario silencioso: lo que llegue dentro espera hasta que acabe.",
  },
  {
    q: "¿Funciona sin conexión?",
    a: "Puedes consultar lo último que viste. Para crear o cambiar tareas hace falta conexión; WeDo te avisa con una franja arriba.",
  },
];

/** Ajustes › Ayuda (the profile menu's «Ayuda» links here). */
export function Help() {
  return (
    <section id="ayuda" aria-labelledby="help-title" className="flex scroll-mt-4 flex-col gap-2">
      <h2 id="help-title" className={`${sheetLabelClass} px-1`}>
        AYUDA
      </h2>
      <div className="rounded-card border border-border bg-surface">
        {QUESTIONS.map(({ q, a }) => (
          <details key={q} className="group border-divider not-first:border-t">
            <summary
              className={`flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-2 text-[15px] font-medium text-ink [&::-webkit-details-marker]:hidden ${focusRing}`}
            >
              {q}
              <ChevronDown aria-hidden size={18} className="shrink-0 text-ink-2 transition-transform group-open:rotate-180" />
            </summary>
            <p className="px-3.5 pb-3.5 text-sm leading-relaxed text-ink-2">{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
