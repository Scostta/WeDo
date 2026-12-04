import { revalidatePath } from "next/cache";

/**
 * Every screen shows group data and the client keeps recently visited tabs
 * alive, so after a change drop all of them, not just the current one.
 * Call from Server Actions only.
 */
export function refreshAllScreens() {
  revalidatePath("/", "layout");
}
