"use client";

import { LogOut } from "lucide-react";
import { signOut } from "@/app/actions/groups";
import { forgetPushOnThisDevice } from "@/components/settings/PushCard";
import { clearCachedPages } from "@/lib/sw";
import { dangerMenuItemClass } from "./ui";

/** «Cerrar sesión»: also forgets the pages saved for offline use and this device's pushes. */
export function SignOutButton() {
  return (
    <form
      action={async () => {
        // While still signed in: the server only lets me delete my own subscription.
        await Promise.all([forgetPushOnThisDevice(), clearCachedPages()]);
        await signOut();
      }}
    >
      <button type="submit" className={dangerMenuItemClass}>
        <LogOut aria-hidden size={18} strokeWidth={2} />
        Cerrar sesión
      </button>
    </form>
  );
}
