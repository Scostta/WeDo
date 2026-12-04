/**
 * PocketBase has no nulls: an empty date is "" and our «no reminder» is -1.
 * The app works with ISO strings and null, so records are converted here.
 */

/** "2026-12-04 10:00:00.000Z" → "2026-12-04T10:00:00.000Z"; "" → null. */
export function fromPbDate(value: string | undefined | null): string | null {
  return value ? new Date(value.replace(" ", "T")).toISOString() : null;
}

/** ISO string or null → what PocketBase stores ("" for none). */
export function toPbDate(value: string | null | undefined): string {
  return value ? new Date(value).toISOString() : "";
}

/** -1 (none) → null. */
export function fromPbMinutes(value: number | undefined | null): number | null {
  return value === undefined || value === null || value < 0 ? null : value;
}

export function toPbMinutes(value: number | null | undefined): number {
  return value ?? -1;
}
