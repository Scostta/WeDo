import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Check, X } from "lucide-react";
import { AccessCodeForm } from "@/components/AccessCodeForm";
import { BrandPage } from "@/components/BrandPage";
import { primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { optionalUser } from "@/lib/auth";
import { getMyGroups } from "@/lib/groups";
import { appOrigin } from "@/lib/guests";
import { checkAuthorize } from "@/lib/oauth/server";
import { approveAuthorization, denyAuthorization } from "./actions";

export const metadata: Metadata = { title: "Conectar con WeDo" };

type Props = PageProps<"/oauth/authorize">;

const CAN = [
  "Ver tus grupos, tus tareas, el resumen de la semana y tus puntos",
  "Crear tareas, completarlas, cambiarlas de persona, fecha o puntos y comentar",
];
const CANNOT = ["Borrar tareas, canjear premios ni tocar miembros o grupos"];

function query(params: Awaited<Props["searchParams"]>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (typeof v === "string") q.set(k, v);
  return q.toString();
}

async function Authorize({ searchParams }: Pick<Props, "searchParams">) {
  const params = await searchParams;
  const check = await checkAuthorize(params, await appOrigin());
  if (!check.ok) {
    // Bad client or redirect URI: say so here, never send anyone anywhere.
    if ("fatal" in check) {
      return (
        <div className="flex flex-col gap-3">
          <h1 className="text-[26px] leading-tight font-bold tracking-[-0.3px] text-title">No se puede conectar</h1>
          <p role="alert" className="text-[15px] text-ink-2">
            {check.fatal}
          </p>
        </div>
      );
    }
    redirect(check.redirectTo);
  }

  const { client } = check.request;
  const here = `/oauth/authorize?${query(params)}`;
  const me = await optionalUser();

  if (!me) {
    return (
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <h1 className="text-[26px] leading-tight font-bold tracking-[-0.3px] text-title">Conectar {client.name} con WeDo</h1>
          <p className="text-[15px] text-ink-2">
            Primero entra en WeDo en este navegador con un código: en la app, ve a Ajustes › «Abrir en otro dispositivo» y
            escríbelo aquí.
          </p>
        </div>
        <AccessCodeForm next={here} label="Entrar y seguir" />
      </div>
    );
  }

  const groups = await getMyGroups();
  const name = groups[0]?.displayName;
  return (
    <form className="flex flex-col gap-5">
      <input type="hidden" name="query" value={query(params)} />
      <div className="flex flex-col gap-2">
        <h1 className="text-[26px] leading-tight font-bold tracking-[-0.3px] text-title">
          {client.name} quiere acceder a tu cuenta de WeDo
        </h1>
        <p className="text-[15px] text-ink-2">
          {name ? `Como ${name}` : "Con tu cuenta"}
          {groups.length ? ` · ${groups.map((g) => g.name).join(", ")}` : ""}
        </p>
      </div>
      <section aria-labelledby="can" className="flex flex-col gap-2 rounded-card border border-border bg-surface p-4">
        <h2 id="can" className="text-sm font-semibold text-ink">
          Podrá
        </h2>
        <ul className="flex flex-col gap-2">
          {CAN.map((t) => (
            <li key={t} className="flex gap-2 text-sm text-ink">
              <Check aria-hidden size={18} className="mt-px shrink-0 text-cat-teal-fg" />
              {t}
            </li>
          ))}
        </ul>
        <h2 className="mt-2 text-sm font-semibold text-ink">No podrá</h2>
        <ul className="flex flex-col gap-2">
          {CANNOT.map((t) => (
            <li key={t} className="flex gap-2 text-sm text-ink">
              <X aria-hidden size={18} className="mt-px shrink-0 text-danger" />
              {t}
            </li>
          ))}
        </ul>
      </section>
      <p className="text-xs text-ink-2">Puedes desconectarlo cuando quieras en Ajustes de WeDo.</p>
      <div className="flex gap-3">
        <button type="submit" formAction={denyAuthorization} className={`${secondaryButtonClass} flex-1`}>
          Cancelar
        </button>
        <button type="submit" formAction={approveAuthorization} className={`${primaryButtonClass} flex-1`}>
          Permitir
        </button>
      </div>
    </form>
  );
}

/**
 * OAuth consent for the Claude connector. Reached from Claude with the
 * authorization request; without a session, sign in here with a device code.
 */
export default function AuthorizePage({ searchParams }: Props) {
  return (
    <BrandPage>
      <Suspense fallback={<div className="h-80" />}>
        <Authorize searchParams={searchParams} />
      </Suspense>
    </BrandPage>
  );
}
