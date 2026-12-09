import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessCodeForm } from "@/components/AccessCodeForm";
import { BrandPage } from "@/components/BrandPage";
import { primaryButtonClass } from "@/components/ui";
import { optionalUser } from "@/lib/auth";
import { hashAccessCode, normalizeInviteCode } from "@/lib/invite";
import { createServiceClient } from "@/lib/pb/server";
import type { DeviceLinkRecord, MemberRecord } from "@/lib/pb/types";

export const metadata: Metadata = { title: "Abrir en este dispositivo" };

/**
 * The link, if it hasn't been used, and the name its person uses in their
 * groups. Whether it has expired is checked by PocketBase when it's used.
 */
async function lookUp(code: string) {
  const service = createServiceClient();
  const [link] = await service.collection("device_links").getFullList<DeviceLinkRecord>({
    filter: service.filter("code_hash = {:hash} && used_at = ''", { hash: hashAccessCode(code) }),
  });
  if (!link) return null;
  const [member] = await service.collection("group_members").getFullList<Pick<MemberRecord, "display_name">>({
    filter: service.filter("user = {:user}", { user: link.user }),
    sort: "created",
    fields: "display_name",
  });
  return { userId: link.user, name: member?.display_name ?? "" };
}

async function Content({ params }: Pick<PageProps<"/dispositivo/[code]">, "params">) {
  const code = normalizeInviteCode(decodeURIComponent((await params).code));
  const [link, me] = await Promise.all([code ? lookUp(code) : null, optionalUser()]);

  if (!code || !link) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-[15px] text-ink-2">
          Este código ha caducado o ya se ha usado. Crea otro en tu otro dispositivo, en Ajustes › «Abrir en otro
          dispositivo». Dura 10 minutos.
        </p>
        <Link href={me ? "/tareas" : "/bienvenida"} className={primaryButtonClass}>
          {me ? "Ir a mis tareas" : "Volver al inicio"}
        </Link>
      </div>
    );
  }
  if (me?.id === link.userId) {
    return (
      <Link href="/tareas" className={primaryButtonClass}>
        Ya estás dentro: ir a tus tareas
      </Link>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {me ? (
        <p role="note" className="rounded-xl bg-danger-bg px-3 py-2.5 text-sm text-danger">
          Este dispositivo ya usa otra cuenta de WeDo. Si sigues, dejará de usarla.
        </p>
      ) : null}
      {/* A button, not on opening: link scanners and chat previews open links too, and the code works once. */}
      <AccessCodeForm code={code} hidden label={link.name ? `Entrar como ${link.name}` : "Entrar"} />
    </div>
  );
}

export default function DispositivoPage({ params }: PageProps<"/dispositivo/[code]">) {
  return (
    <BrandPage title="Abrir WeDo en este dispositivo" subtitle="Usarás aquí la misma cuenta, con todos tus grupos.">
      <Suspense fallback={<div className="h-24" />}>
        <Content params={params} />
      </Suspense>
    </BrandPage>
  );
}
