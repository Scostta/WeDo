"use client";

import { Smile } from "lucide-react";
import { CATEGORY_CHIP, groupColor } from "@/lib/colors";
import { lastEmoji } from "@/lib/group-icons";
import { focusRing } from "./ui";

/**
 * The small square next to the group's name, as in WhatsApp: tap it and pick
 * an emoji from the keyboard. Typing another emoji replaces it; deleting it
 * goes back to the group's initial. Anything that isn't an emoji is ignored.
 */
export function GroupIconPicker({
  id,
  name,
  icon,
  onPick,
  disabled = false,
}: {
  id: string;
  name: string;
  icon: string;
  onPick: (icon: string) => void;
  disabled?: boolean;
}) {
  const color = id ? groupColor(id) : "slate";
  return (
    <span className="relative shrink-0">
      <input
        aria-label="Emoji del grupo"
        aria-describedby="group-emoji-hint"
        value={icon}
        disabled={disabled}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="done"
        placeholder={(name.trim().charAt(0) || "?").toUpperCase()}
        onChange={(e) => {
          const typed = e.target.value;
          if (!typed) return onPick("");
          const emoji = lastEmoji(typed);
          if (emoji && emoji !== icon) onPick(emoji);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        className={`block size-12 cursor-pointer rounded-2xl text-center text-[26px] leading-none caret-transparent outline-none placeholder:text-xl placeholder:font-bold placeholder:text-current disabled:opacity-60 ${CATEGORY_CHIP[color]} ${focusRing} focus-visible:outline-2`}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full border border-border bg-surface text-ink-2"
      >
        <Smile size={12} strokeWidth={2.5} />
      </span>
    </span>
  );
}

/** The line that explains the square (its id is referenced by the field). */
export function GroupIconHint() {
  return (
    <p id="group-emoji-hint" className="text-xs text-ink-2">
      Toca el cuadrado y elige un emoji del teclado.
    </p>
  );
}
