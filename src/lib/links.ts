/** The link that opens «¿Quién eres?» for a group: /unirse/CASA-4KQ7. */
export function inviteUrl(origin: string, code: string): string {
  return `${origin}/unirse/${encodeURIComponent(code)}`;
}

/** The link that opens my account on another device: /dispositivo/K7QM-3XPA. */
export function deviceUrl(origin: string, code: string): string {
  return `${origin}/dispositivo/${encodeURIComponent(code)}`;
}
