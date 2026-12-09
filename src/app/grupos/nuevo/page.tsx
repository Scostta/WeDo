import type { Metadata } from "next";
import { Suspense } from "react";
import { BrandPage } from "@/components/BrandPage";
import { optionalUser } from "@/lib/auth";
import { getMyGroups } from "@/lib/groups";
import { NewGroupForm } from "./NewGroupForm";

export const metadata: Metadata = { title: "Nuevo grupo" };

async function Form() {
  const me = await optionalUser();
  // Suggest the name already used in another group.
  const groups = me ? await getMyGroups() : [];
  return <NewGroupForm defaultMyName={groups[0]?.displayName ?? ""} cancelHref={me ? "/grupos" : "/bienvenida"} />;
}

/** Open without an account: the first group also creates this device's person. */
export default function NuevoGrupoPage() {
  return (
    <BrandPage>
      <Suspense fallback={<div className="h-96" />}>
        <Form />
      </Suspense>
    </BrandPage>
  );
}
