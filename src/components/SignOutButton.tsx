"use client";

import { LogOut } from "lucide-react";
import { signOut } from "@/app/actions/groups";
import { clearCachedPages } from "@/lib/sw";
import { dangerMenuItemClass } from "./ui";

/** «Cerrar sesión»: also forgets the pages saved for offline use. */
export function SignOutButton() {
  return (
    <form action={signOut} onSubmit={() => void clearCachedPages()}>
      <button type="submit" className={dangerMenuItemClass}>
        <LogOut aria-hidden size={18} strokeWidth={2} />
        Cerrar sesión
      </button>
    </form>
  );
}
