import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BrandPage } from "@/components/BrandPage";
import { primaryButtonClass } from "@/components/ui";
import { optionalUser } from "@/lib/auth";
import { normalizeInviteCode } from "@/lib/invite";
import { createServiceClient } from "@/lib/pb/server";
import type { GroupRecord, MemberRecord } from "@/lib/pb/types";
import { JoinChoices } from "./JoinChoices";

export const metadata: Metadata = { title: "Únete al grupo" };

/** The group behind an invite link, with its people (read by the service account: there may be no session yet). */
async function groupFor(code: string) {
  const service = createServiceClient();
  const [group] = await service
    .collection("groups")
    .getFullList<GroupRecord>({ filter: service.filter("invite_code = {:code}", { code }), fields: "id,name" });
  if (!group) return null;
  const members = await service.collection("group_members").getFullList<MemberRecord>({
    filter: service.filter("group = {:group}", { group: group.id }),
    sort: "created",
    fields: "id,user,display_name,joined_at",
  });
  return { group, members };
}

async function Join({ params }: Pick<PageProps<"/unirse/[code]">, "params">) {
  const code = normalizeInviteCode(decodeURIComponent((await params).code));
  const [found, me] = await Promise.all([code ? groupFor(code) : null, optionalUser()]);

  if (!code || !found) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-[26px] leading-tight font-bold tracking-[-0.3px] text-title">Este enlace no funciona</h1>
        <p className="text-[15px] text-ink-2">Pide uno nuevo a quien te lo pasó.</p>
        <Link href={me ? "/grupos" : "/bienvenida"} className={primaryButtonClass}>
          {me ? "Ir a mis grupos" : "Volver al inicio"}
        </Link>
      </div>
    );
  }

  // Already in: just open the group (/ir switches to it).
  if (me && found.members.some((m) => m.user === me.id)) redirect(`/ir?grupo=${found.group.id}`);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h1 className="text-[26px] leading-tight font-bold tracking-[-0.3px] text-title">Únete a «{found.group.name}»</h1>
        <p className="text-[15px] text-ink-2">¿Quién eres? Elige tu nombre para entrar.</p>
      </div>
      <JoinChoices
        code={code}
        choices={found.members.map((m) => ({ id: m.id, name: m.display_name, joined: m.joined_at !== "" }))}
      />
    </div>
  );
}

export default function UnirsePage({ params }: PageProps<"/unirse/[code]">) {
  return (
    <BrandPage>
      <Suspense fallback={<div className="h-72" />}>
        <Join params={params} />
      </Suspense>
    </BrandPage>
  );
}
