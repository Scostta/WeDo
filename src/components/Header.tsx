import type { ReactNode } from "react";
import { Bell, ChevronDown, UserRound } from "lucide-react";

const iconButton =
  "grid size-11 place-items-center rounded-full text-ink-2 hover:bg-segment focus-visible:outline-2 focus-visible:outline-primary";

/**
 * Common header for the 4 tabs: group switcher + title on the left, bell and
 * avatar on the right, and an optional second row with the screen's controls.
 * The buttons get their actions in later phases (groups: 1, notices: 6).
 */
export function Header({ title, children }: { title: string; children?: ReactNode }) {
  const groupName = "Casa"; // Placeholder until groups exist (phase 1).

  return (
    <header className="sticky top-0 z-10 bg-bg pt-[env(safe-area-inset-top)]">
      <div className="flex items-start justify-between gap-2 px-4 pt-2">
        <div className="min-w-0">
          <button
            type="button"
            aria-label={`${groupName}, cambiar de grupo`}
            className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-sm font-semibold text-ink-2 hover:bg-segment focus-visible:outline-2 focus-visible:outline-primary"
          >
            <span className="truncate">{groupName}</span>
            <ChevronDown aria-hidden size={16} />
          </button>
          <h1 className="text-2xl leading-tight font-bold text-title">{title}</h1>
        </div>
        <div className="flex shrink-0 items-center gap-1 pt-1">
          <button type="button" aria-label="Avisos" className={iconButton}>
            <Bell aria-hidden size={22} strokeWidth={1.75} />
          </button>
          <button type="button" aria-label="Perfil y ajustes" className={iconButton}>
            <span className="grid size-9 place-items-center rounded-full bg-avatar text-ink">
              <UserRound aria-hidden size={18} strokeWidth={1.75} />
            </span>
          </button>
        </div>
      </div>
      {children ? <div className="flex items-center gap-2 px-4 pt-3 pb-3">{children}</div> : null}
    </header>
  );
}
