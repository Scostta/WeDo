import { UserRound } from "lucide-react";

/** What a task without assignee shows (avatar null). */
export const UNASSIGNED_LABEL = "Sin asignar";

/**
 * People are always a neutral avatar: initial on lavender. The signed-in user's
 * own avatar (header, profile menu) is the dark variant, as in the design.
 * The initial is drawn with CSS, not text: it's decoration, and as text it
 * would leak into the visible label of the control around it (WCAG 2.5.3).
 * `name` null: nobody (an unassigned task), a dashed circle with a person icon.
 */
export function Avatar({
  name,
  size = 40,
  me = false,
  pending = false,
}: {
  name: string | null;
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
