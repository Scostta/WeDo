import { CATEGORY_CHIP, CATEGORY_DOT, type CategoryColor } from "@/lib/colors";

/** Category name on its pastel color with a dot. Without color: «Sin categoría» style. */
export function CategoryPill({
  name,
  color,
  size = "md",
}: {
  name: string;
  color: CategoryColor | null;
  size?: "sm" | "md";
}) {
  const sizes = size === "sm" ? "gap-[5px] px-2 py-0.5 text-xs font-medium" : "gap-2 px-3 py-1.5 text-[15px] font-semibold";
  const colors = color ? CATEGORY_CHIP[color] : "bg-segment text-ink-2";
  return (
    <span className={`inline-flex items-center rounded-full ${sizes} ${colors}`}>
      <span aria-hidden className={`shrink-0 rounded-full ${size === "sm" ? "size-1.5" : "size-2"} ${color ? CATEGORY_DOT[color] : "bg-ink-3"}`} />
      {name}
    </span>
  );
}
