import { createHash, randomBytes } from "node:crypto";

// 31 characters: no 0/O, 1/I/L, so a code read aloud or typed is hard to get wrong.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** A new invite code, like CASA-4KQ7. */
export function newInviteCode(bytes: Uint8Array = randomBytes(8)): string {
  let code = "";
  for (let i = 0; i < 8; i++) {
    if (i === 4) code += "-";
    code += ALPHABET[bytes[i]! % ALPHABET.length];
  }
  return code;
}

/** What someone typed («casa 4kq7», «CASA4KQ7»…) as a stored code, or null if it can't be one. */
export function normalizeInviteCode(input: string): string | null {
  const raw = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return raw.length === 8 ? `${raw.slice(0, 4)}-${raw.slice(4)}` : null;
}

/**
 * Device codes (same look as invite codes, one use, 10 minutes) are stored
 * only as their sha256, so the table can't be used to sign in.
 */
export function hashAccessCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

export const DEVICE_CODE_MINUTES = 10;
