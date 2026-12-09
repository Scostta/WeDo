"use client";

import { LogOut } from "lucide-react";
import { signOut } from "@/app/actions/groups";
import { forgetPushOnThisDevice } from "@/components/settings/PushCard";
import { clearCachedPages } from "@/lib/sw";
import { dangerMenuItemClass } from "./ui";

/** «Salir de este dispositivo»: also forgets the pages saved for offline use and this device's pushes. */
export function SignOutButton() {
  return (
    <form
      action={async () => {
        // While still signed in: the server only lets me delete my own subscription.
        await Promise.all([forgetPushOnThisDevice(), clearCachedPages()]);
        await signOut();
      }}
    >
      <button type="submit" aria-describedby="sign-out-note" className={dangerMenuItemClass}>
        <LogOut aria-hidden size={18} strokeWidth={2} />
        Salir de este dispositivo
      </button>
      <p id="sign-out-note" className="px-2.5 pb-1.5 text-xs text-ink-2">
        Para volver necesitarás un código de otro dispositivo tuyo (Ajustes) o que alguien del grupo te libere.
      </p>
    </form>
  );
}
