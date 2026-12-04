/**
 * People are always a neutral avatar: initial on lavender. The signed-in user's
 * own avatar (header, profile menu) is the dark variant, as in the design.
 */
export function Avatar({
  name,
  size = 40,
  me = false,
}: {
  name: string;
  size?: 20 | 24 | 30 | 36 | 40 | 44 | 48;
  me?: boolean;
}) {
  const sizes = { 20: "size-5 text-[10px]", 24: "size-6 text-[11px]", 30: "size-[30px] text-xs", 36: "size-9 text-sm", 40: "size-10 text-[15px]", 44: "size-11 text-base", 48: "size-12 text-lg" };
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full font-semibold ${sizes[size]} ${
        me ? "bg-ink text-white" : "bg-avatar text-ink"
      }`}
    >
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}
