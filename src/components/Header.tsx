import { Suspense, type ReactNode } from "react";
import { Bell } from "lucide-react";
import { getActiveGroup } from "@/lib/groups";
import { GroupSwitcher } from "./GroupSwitcher";
import { NotificationsBell } from "./notifications/NotificationsBell";
import { ProfileMenu } from "./ProfileMenu";

async function GroupMenu() {
  const { active, groups } = await getActiveGroup();
  return <GroupSwitcher groups={groups} activeId={active.id} />;
}

/**
 * Common header for the 4 tabs: group switcher + title on the left, bell and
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
