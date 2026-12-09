import type { Metadata } from "next";
import { Suspense } from "react";
import { BrandPage } from "@/components/BrandPage";
import { pbId } from "@/lib/pb/ids";
import { Ready } from "./Ready";

export const metadata: Metadata = { title: "¡Listo!" };

async function ReadyFor({ searchParams }: Pick<PageProps<"/listo">, "searchParams">) {
  const group = pbId.safeParse((await searchParams).grupo);
  return <Ready next={group.success ? `/${group.data}/tareas` : "/"} />;
}

/** `/listo?grupo=<id>`: right after creating or joining a group. */
export default function ListoPage({ searchParams }: PageProps<"/listo">) {
  return (
    <BrandPage>
      <Suspense fallback={<div className="h-72" />}>
        <ReadyFor searchParams={searchParams} />
      </Suspense>
    </BrandPage>
  );
}
