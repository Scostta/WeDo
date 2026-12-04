export const CATEGORY_COLORS = ["teal", "amber", "slate", "pink", "indigo", "lime"] as const;
export type CategoryColor = (typeof CATEGORY_COLORS)[number];

/** Pastel chip classes per category color (`fg` meets AA on its `bg`). */
export const CATEGORY_CHIP: Record<CategoryColor, string> = {
  teal: "bg-cat-teal-bg text-cat-teal-fg",
  amber: "bg-cat-amber-bg text-cat-amber-fg",
  slate: "bg-cat-slate-bg text-cat-slate-fg",
  pink: "bg-cat-pink-bg text-cat-pink-fg",
  indigo: "bg-cat-indigo-bg text-cat-indigo-fg",
  lime: "bg-cat-lime-bg text-cat-lime-fg",
};

/** Stable color for a group's tile in the switcher (groups have no color column). */
export function groupColor(groupId: string): CategoryColor {
  let hash = 0;
  for (const ch of groupId) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return CATEGORY_COLORS[hash % CATEGORY_COLORS.length]!;
}
