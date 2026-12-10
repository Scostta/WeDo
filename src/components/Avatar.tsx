import { UserRound } from "lucide-react";

/** What a task without assignee shows (avatar null). */
export const UNASSIGNED_LABEL = "Sin asignar";

/**
 * People are their profile photo, or a neutral avatar: initial on lavender
 * (never a category color). The signed-in user's own initial (header, profile
 * menu) is the dark variant, as in the design.
 * The initial is drawn with CSS, not text: it's decoration, and as text it
 * would leak into the visible label of the control around it (WCAG 2.5.3).
 * `name` null: nobody (an unassigned task), a dashed circle with a person icon.
 */
export function Avatar({
  name,
  size = 40,
  photo = null,
  me = false,
  pending = false,
}: {
  name: string | null;
  /** Their photo's URL (users.avatar): shown instead of the initial. */
  photo?: string | null;
  size?: 20 | 24 | 30 | 36 | 40 | 44 | 48;
  me?: boolean;
  /** A participant who hasn't opened the link yet: dashed outline. */
  pending?: boolean;
}) {
  const sizes = {
    20: "size-5 text-[10px]",
    24: "size-6 text-[11px]",
    30: "size-[30px] text-xs",
    36: "size-9 text-sm",
    40: "size-10 text-[15px]",
    44: "size-11 text-base",
    48: "size-12 text-lg",
  };
  if (name === null) {
    return (
      <span
        aria-hidden
        className={`grid shrink-0 place-items-center rounded-full border-[1.5px] border-dashed border-ink-3 bg-surface text-ink-2 ${sizes[size]}`}
      >
        <UserRound size={size <= 24 ? 12 : size <= 36 ? 15 : 20} strokeWidth={2} />
      </span>
    );
  }
  if (photo) {
    return (
      // A small square photo from PocketBase, already 256 px: next/image would add nothing.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photo}
        alt=""
        aria-hidden
        loading="lazy"
        decoding="async"
        className={`shrink-0 rounded-full bg-avatar object-cover ${sizes[size]} ${pending ? "opacity-60" : ""}`}
      />
    );
  }
  return (
    <span
      aria-hidden
      data-initial={name.trim().charAt(0).toUpperCase() || "?"}
      className={`grid shrink-0 place-items-center rounded-full font-semibold before:content-[attr(data-initial)] ${sizes[size]} ${
        me ? "bg-ink text-white" : pending ? "border-[1.5px] border-dashed border-ink-3 bg-surface text-ink-2" : "bg-avatar text-ink"
      }`}
    />
  );
}
