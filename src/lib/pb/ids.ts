import { z } from "zod";

/** A PocketBase record id: 15 lowercase letters and digits. */
export const pbId = z.string().regex(/^[a-z0-9]{15}$/);
