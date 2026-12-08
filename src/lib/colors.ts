export const CATEGORY_COLORS = [
  "teal",
  "amber",
  "slate",
  "pink",
  "indigo",
  "lime",
  "orange",
  "cyan",
  "green",
  "sand",
  "brown",
  "olive",
] as const;
export type CategoryColor = (typeof CATEGORY_COLORS)[number];

/** Pastel chip classes per category color (`fg` meets AA on its `bg`). */
export const CATEGORY_CHIP: Record<CategoryColor, string> = {
  teal: "bg-cat-teal-bg text-cat-teal-fg",
  amber: "bg-cat-amber-bg text-cat-amber-fg",
  slate: "bg-cat-slate-bg text-cat-slate-fg",
  pink: "bg-cat-pink-bg text-cat-pink-fg",
  indigo: "bg-cat-indigo-bg text-cat-indigo-fg",
  lime: "bg-cat-lime-bg text-cat-lime-fg",
  orange: "bg-cat-orange-bg text-cat-orange-fg",
  cyan: "bg-cat-cyan-bg text-cat-cyan-fg",
  green: "bg-cat-green-bg text-cat-green-fg",
  sand: "bg-cat-sand-bg text-cat-sand-fg",
  brown: "bg-cat-brown-bg text-cat-brown-fg",
  olive: "bg-cat-olive-bg text-cat-olive-fg",
};

/** Stable color for a group's tile in the switcher (groups have no color column). */
export function groupColor(groupId: string): CategoryColor {
  let hash = 0;
  for (const ch of groupId) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return CATEGORY_COLORS[hash % CATEGORY_COLORS.length]!;
}

/**
 * Color for a new category: a random one among the least used in the group,
 * so the first 12 categories never repeat a color.
 */
export function pickCategoryColor(used: readonly CategoryColor[], random: () => number = Math.random): CategoryColor {
  const count = (c: CategoryColor) => used.filter((u) => u === c).length;
  const least = Math.min(...CATEGORY_COLORS.map(count));
  const free = CATEGORY_COLORS.filter((c) => count(c) === least);
  return free[Math.floor(random() * free.length)] ?? free[0]!;
}

/** Dot / progress-bar classes per category color. */
export const CATEGORY_DOT: Record<CategoryColor, string> = {
  teal: "bg-cat-teal-dot",
  amber: "bg-cat-amber-dot",
  slate: "bg-cat-slate-dot",
  pink: "bg-cat-pink-dot",
  indigo: "bg-cat-indigo-dot",
  lime: "bg-cat-lime-dot",
  orange: "bg-cat-orange-dot",
  cyan: "bg-cat-cyan-dot",
  green: "bg-cat-green-dot",
  sand: "bg-cat-sand-dot",
  brown: "bg-cat-brown-dot",
  olive: "bg-cat-olive-dot",
};

/** Names for screen readers ("Color menta"). */
export const CATEGORY_COLOR_NAME: Record<CategoryColor, string> = {
  teal: "menta",
  amber: "mantequilla",
  slate: "gris",
  pink: "rosa",
  indigo: "azul cielo",
  lime: "lima",
  orange: "melocotón",
  cyan: "turquesa",
  green: "verde",
  sand: "arena",
  brown: "cacao",
  olive: "oliva",
};
