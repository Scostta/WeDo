import Link from "next/link";
import { CircleHelp, CircleUserRound, SlidersVertical, UserPlus } from "lucide-react";
import { getUser } from "@/lib/auth";
import { getActiveGroup } from "@/lib/groups";
import { groupPath } from "@/lib/group-path";
import type { GroupParams } from "./Header";
import { Avatar } from "./Avatar";
import { Popover } from "./Popover";
import { SignOutButton } from "./SignOutButton";
import { focusRing, menuItemClass } from "./ui";

/** The avatar in the header and the profile popover it opens. */
export async function ProfileMenu({ params }: { params: GroupParams }) {
  const [{ active, groups }, user] = await Promise.all([getActiveGroup((await params).grupo), getUser()]);
  const role = active.role === "admin" ? "Admin" : "Miembro";
  const groupCount = `${groups.length} ${groups.length === 1 ? "grupo" : "grupos"}`;

  return (
    <Popover
      label="Perfil y ajustes"
      side="right"
      top={72}
      triggerLabel="Tu perfil y ajustes"
      triggerClassName={`rounded-full ${focusRing}`}
      trigger={<Avatar name={active.displayName} photo={user.photo} size={44} me />}
    >
      <div className="flex items-center gap-3 px-2.5 pt-2.5 pb-3.5">
        <Avatar name={active.displayName} photo={user.photo} size={48} me />
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate text-[17px] font-semibold">{active.displayName}</span>
          <span className="text-xs text-ink-2">
            {role} de {active.name} · {groupCount}
          </span>
        </div>
      </div>
      <div className="mx-1.5 h-px bg-divider" />
      <Link href="/cuenta" className={menuItemClass}>
        <CircleUserRound aria-hidden size={18} strokeWidth={2} />
        Tu cuenta
      </Link>
      <Link href="/ajustes" className={menuItemClass}>
        <SlidersVertical aria-hidden size={18} strokeWidth={2} />
        Ajustes y avisos
      </Link>
      <Link href={groupPath(active.id, "/grupo?vista=miembros")} className={menuItemClass}>
        <UserPlus aria-hidden size={18} strokeWidth={2} />
        Invitar a {active.name}
      </Link>
      <Link href="/ayuda" className={menuItemClass}>
        <CircleHelp aria-hidden size={18} strokeWidth={2} />
        Ayuda
      </Link>
      <div className="mx-1.5 my-1 h-px bg-divider" />
      <SignOutButton />
    </Popover>
  );
}
