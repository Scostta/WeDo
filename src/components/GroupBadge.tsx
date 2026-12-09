import { CATEGORY_CHIP, groupColor } from "@/lib/colors";
import { isEmoji } from "@/lib/group-icons";

const SIZES = {
  28: "size-7 rounded-lg text-[13px] [--emoji:16px]",
  40: "size-10 rounded-xl text-[17px] [--emoji:22px]",
  48: "size-12 rounded-2xl text-xl [--emoji:26px]",
};

/**
 * A group's picture: its emoji (or initial) on its pastel color (from its id,
 * the same in every screen). Decoration: the group's name is always next to
 * it. Drawn with CSS, not text, so it doesn't leak into the name of a link
 * around it (WCAG 2.5.3).
 */
export function GroupBadge({
  id,
  name,
  icon,
  size = 40,
}: {
  id: string;
  name: string;
  icon: string;
  size?: keyof typeof SIZES;
}) {
  const emoji = isEmoji(icon) ? icon : null;
  // A group not created yet has no id (and no color of its own).
  const color = id ? groupColor(id) : "slate";
  return (
    <span
      aria-hidden
      data-initial={emoji ?? (name.trim().charAt(0).toUpperCase() || "?")}
      className={`grid shrink-0 place-items-center font-bold before:content-[attr(data-initial)] ${
        emoji ? "before:text-(length:--emoji) before:leading-none" : ""
      } ${SIZES[size]} ${CATEGORY_CHIP[color]}`}
    />
  );
}
