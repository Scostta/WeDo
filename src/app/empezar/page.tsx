import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BrandPage } from "@/components/BrandPage";
import { SegmentedLinks } from "@/components/segmented";
import { textButtonClass } from "@/components/ui";
import { getMyGroups } from "@/lib/groups";
import { CreateGroupForm, JoinGroupForm } from "./GroupForms";

export const metadata: Metadata = { title: "Crear o unirte a un grupo" };

async function Start({ searchParams }: { searchParams: PageProps<"/empezar">["searchParams"] }) {
  const params = await searchParams;
  const code = typeof params.codigo === "string" ? params.codigo : "";
  const mode = params.modo === "unirme" || code ? "unirme" : "crear";
  const groups = await getMyGroups();
  // Suggest the name already used in another group.
  const defaultName = groups[0]?.displayName ?? "";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex">
        <SegmentedLinks
          label="Crear o unirte"
          selected={mode}
          options={[
            { value: "crear", label: "Crear grupo", href: "/empezar" },
            { value: "unirme", label: "Tengo un código", href: "/empezar?modo=unirme" },
          ]}
        />
      </div>
      {mode === "crear" ? (
        <CreateGroupForm defaultName={defaultName} />
      ) : (
        <JoinGroupForm defaultName={defaultName} defaultCode={code} />
      )}
      {groups.length > 0 ? (
        <Link href="/tareas" className={textButtonClass}>
          Volver a mis tareas
        </Link>
      ) : null}
    </div>
  );
}

export default function EmpezarPage({ searchParams }: PageProps<"/empezar">) {
  return (
    <BrandPage
      title="Tu grupo"
      subtitle="Crea un grupo para tu casa, tu familia o un viaje, o únete al de alguien con su código."
    >
      <Suspense fallback={<div className="h-72" />}>
        <Start searchParams={searchParams} />
      </Suspense>
    </BrandPage>
  );
}
