import { fold } from "@/lib/parse/normalize";

export const MAX_PARTICIPANTS = 20;
export const MAX_NAME = 40;

/** «  patricia » and «Patrícia» are the same name in a group (as the quick-add parser sees them). */
export function sameName(a: string, b: string): boolean {
  return fold(a.trim()).replace(/\s+/g, " ") === fold(b.trim()).replace(/\s+/g, " ");
}

/** Spaces tidied up: «  Ana   María » → «Ana María». */
export function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

/** Problem with a new name next to the ones already there, or null. */
export function nameError(name: string, taken: string[]): string | null {
  const clean = cleanName(name);
  if (!clean) return "Escribe un nombre.";
  if (clean.length > MAX_NAME) return `Máximo ${MAX_NAME} letras.`;
  if (taken.some((t) => sameName(t, clean))) return `Ya hay alguien llamado ${clean}.`;
  return null;
}

/**
 * The people of a new group: me plus the others typed in the list (empty rows
 * ignored). Names must be different, because the quick-add parser finds
 * people by name.
 */
export function checkParticipants(
  myName: string,
  others: string[],
): { ok: true; myName: string; others: string[] } | { ok: false; error: string } {
  const me = cleanName(myName);
  const meError = nameError(me, []);
  if (meError) return { ok: false, error: meError === "Escribe un nombre." ? "Escribe tu nombre." : meError };

  const names: string[] = [];
  for (const raw of others) {
    if (!cleanName(raw)) continue;
    const error = nameError(raw, [me, ...names]);
    if (error) return { ok: false, error };
    names.push(cleanName(raw));
  }
  if (names.length > MAX_PARTICIPANTS) return { ok: false, error: `Como mucho ${MAX_PARTICIPANTS} participantes.` };
  return { ok: true, myName: me, others: names };
}
