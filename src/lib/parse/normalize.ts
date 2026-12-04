/**
 * Lowercase without accents, one character per input character, so match
 * positions on the folded text are valid on the original («Mañana» → «manana»).
 */
export function fold(text: string): string {
  let out = "";
  for (const ch of text) {
    const folded = ch.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    out += folded.charAt(0) || ch;
  }
  return out;
}

/** A regex for whole words/phrases on folded text. */
export function words(source: string): RegExp {
  return new RegExp(`(?<![a-z0-9])(?:${source})(?![a-z0-9])`, "g");
}

const NUMBER_WORDS: Record<string, number> = {
  un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8,
  nueve: 9, diez: 10, once: 11, doce: 12, quince: 15, veinte: 20, treinta: 30,
};

export const NUMBER = `\\d{1,2}|${Object.keys(NUMBER_WORDS).join("|")}`;

export function toNumber(value: string): number {
  return /^\d+$/.test(value) ? Number(value) : (NUMBER_WORDS[value] ?? NaN);
}
