import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { Bell, ChevronLeft } from "lucide-react";
import { getBalance } from "@/lib/balance";
import { getActiveGroup } from "@/lib/groups";
import { GroupBadge } from "./GroupBadge";
import { NotificationsBell } from "./notifications/NotificationsBell";
import { PointsPill } from "./Points";
import { ProfileMenu } from "./ProfileMenu";
import { focusRing } from "./ui";

export type GroupParams = Promise<{ grupo: string }>;

/** «‹ [icono] Casa»: back to the list of my groups, as in Tricount. */
async function BackToGroups({ params }: { params: GroupParams }) {
  const { active } = await getActiveGroup((await params).grupo);
  return (
    <Link
      href="/grupos"
      className={`-my-1.5 -ml-2 inline-flex h-11 max-w-64 items-center gap-1.5 self-start rounded-lg pr-2 text-[13px] font-semibold text-ink-2 hover:text-ink ${focusRing}`}
    >
      <ChevronLeft aria-hidden size={20} strokeWidth={2} className="shrink-0" />
      <GroupBadge id={active.id} name={active.name} icon={active.icon} size={28} />
      <span className="truncate">
        <span className="sr-only">Volver a tus grupos: </span>
        {active.name}
      </span>
    </Link>
  );
}

/** «★ 12»: my points in this group (only mine: no ranking). Opens Grupo › Premios. */
async function Balance({ params }: { params: GroupParams }) {
  const { grupo } = await params;
  const [{ active }, points] = await Promise.all([getActiveGroup(grupo), getBalance(grupo)]);
  return (
    <Link href={`/${active.id}/grupo?vista=premios`} className={`grid h-11 place-items-center rounded-full ${focusRing}`}>
      <PointsPill points={points} size="md" spoken={`Tus puntos en ${active.name}: ${points}`} />
    </Link>
  );
}

/**
 * Common header for the 4 tabs: the way back to my groups + title on the left,
 * my points, bell and avatar on the right, and an optional second row with the screen's
 * controls. The group and the avatar depend on the session, so they stream in.
 */
export function Header({ params, title, children }: { params: GroupParams; title: string; children?: ReactNode }) {
  return (
    <header className="sticky top-0 z-10 bg-bg pt-[calc(env(safe-area-inset-top)+14px)]">
      <div className="flex items-center justify-between gap-3 px-5 pb-2">
        <div className="flex min-w-0 flex-col gap-1">
          <Suspense fallback={<span className="my-1.5 h-7 w-24 rounded bg-segment" />}>
            <BackToGroups params={params} />
          </Suspense>
          <h1 className="text-[30px] leading-[1.1] font-bold tracking-[-0.5px] text-title">{title}</h1>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Suspense fallback={<span className="h-9 w-14 rounded-full bg-segment" />}>
            <Balance params={params} />
          </Suspense>
          <Suspense
            fallback={
              <span aria-hidden className="grid size-11 place-items-center rounded-full border border-border bg-surface text-ink">
                <Bell size={20} strokeWidth={2} />
              </span>
            }
          >
            <NotificationsBell />
          </Suspense>
          <Suspense fallback={<span className="size-11 rounded-full bg-segment" />}>
            <ProfileMenu params={params} />
          </Suspense>
        </div>
      </div>
      {children ? <div className="flex items-center gap-2 px-5 pt-1 pb-3">{children}</div> : null}
    </header>
  );
}
