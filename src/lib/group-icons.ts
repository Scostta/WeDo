/**
 * A group's icon is one emoji, picked from the phone's keyboard as in
 * WhatsApp (empty: the group's initial). The only emoji in the UI: everything
 * else uses stroke icons.
 */

/** Longest emoji we accept, in UTF-16 units (families and flags with modifiers fit). */
export const MAX_ICON_LENGTH = 32;

const graphemes = (text: string) => [...new Intl.Segmenter("es", { granularity: "grapheme" }).segment(text)].map((s) => s.segment);

/** One single emoji: a pictograph (with its modifiers and joins) or a flag. */
export function isEmoji(value: string): boolean {
  if (!value || value.length > MAX_ICON_LENGTH) return false;
  const parts = graphemes(value);
  if (parts.length !== 1) return false;
  return /\p{Extended_Pictographic}/u.test(value) || /^\p{Regional_Indicator}{2}$/u.test(value);
}

/**
 * What the icon field keeps from what was typed: the last emoji, or null if
 * there's none («a», «12»…). Typing a new emoji replaces the old one.
 */
export function lastEmoji(typed: string): string | null {
  const emojis = graphemes(typed).filter(isEmoji);
  return emojis.at(-1) ?? null;
}
