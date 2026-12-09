import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { Bell, ChevronDown } from "lucide-react";
import { getActiveGroup } from "@/lib/groups";
import { NotificationsBell } from "./notifications/NotificationsBell";
import { ProfileMenu } from "./ProfileMenu";
import { focusRing } from "./ui";

/** «Casa ▾»: opens the list of my groups. */
async function GroupMenu() {
  const { active } = await getActiveGroup();
  return (
    <Link
      href="/grupos"
      aria-label={`Cambiar de grupo. Grupo actual: ${active.name}`}
      className={`-my-2 -ml-2 inline-flex h-11 max-w-56 items-center gap-1 self-start rounded-lg px-2 text-[13px] font-semibold text-ink-2 hover:text-ink ${focusRing}`}
    >
      <span className="truncate">{active.name}</span>
      <ChevronDown aria-hidden size={16} strokeWidth={2} />
    </Link>
  );
}

/**
 * Common header for the 4 tabs: group name (to /grupos) + title on the left, bell and
 * avatar on the right, and an optional second row with the screen's controls.
 * The group and the avatar depend on the session, so they stream in.
 */
export function Header({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="sticky top-0 z-10 bg-bg pt-[calc(env(safe-area-inset-top)+18px)]">
      <div className="flex items-center justify-between gap-3 px-5 pb-2">
        <div className="flex min-w-0 flex-col">
          <Suspense fallback={<span className="my-1.5 h-4 w-16 rounded bg-segment" />}>
            <GroupMenu />
          </Suspense>
          <h1 className="text-[30px] leading-[1.1] font-bold tracking-[-0.5px] text-title">{title}</h1>
        </div>
        <div className="flex shrink-0 items-center gap-2">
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
            <ProfileMenu />
          </Suspense>
        </div>
      </div>
      {children ? <div className="flex items-center gap-2 px-5 pt-1 pb-3">{children}</div> : null}
    </header>
  );
}
