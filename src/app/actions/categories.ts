"use server";

import { z } from "zod";
import { CATEGORY_COLORS } from "@/lib/colors";
import { getActiveGroup } from "@/lib/groups";
import { pbId } from "@/lib/pb/ids";
import { createClient } from "@/lib/pb/server";
import type { CategoryRecord } from "@/lib/pb/types";
import { refreshAllScreens } from "@/lib/revalidate";
import type { ActionResult } from "./tasks";

const categoriesSchema = z
  .array(
    z.object({
      id: pbId.optional(), // missing: new category
      name: z.string().trim().min(1, "Ponle nombre a cada categoría.").max(40, "Máximo 40 letras."),
      color: z.enum(CATEGORY_COLORS),
    }),
  )
  .max(30, "Como mucho 30 categorías.");

export type CategoryInput = z.input<typeof categoriesSchema>[number];

/**
 * Saves the whole list from the category editor in one transaction (a
 * PocketBase batch): categories that are gone are deleted (their tasks go to
 * «Sin categoría»), the rest updated and the new ones created, in order.
 */
export async function saveCategories(list: CategoryInput[]): Promise<ActionResult> {
  const input = categoriesSchema.safeParse(list);
  if (!input.success) return { error: input.error.issues[0]?.message ?? "Revisa las categorías." };

  const { active } = await getActiveGroup();
  const pb = await createClient();
  try {
    const existing = await pb.collection("categories").getFullList<Pick<CategoryRecord, "id">>({
      filter: pb.filter("group = {:group}", { group: active.id }),
      fields: "id",
    });
    const keep = new Set(input.data.map((c) => c.id).filter(Boolean));
    // Ids from another group: the editor was opened in a group that isn't the
    // active one any more (switched in another tab). Saving would delete this
    // group's categories, so nothing is touched.
    const mine = new Set(existing.map((c) => c.id));
    if ([...keep].some((id) => !mine.has(id!))) {
      return { error: "Has cambiado de grupo en otra pantalla. Recarga y vuelve a probar." };
    }
    const batch = pb.createBatch();
    for (const c of existing) if (!keep.has(c.id)) batch.collection("categories").delete(c.id);
    input.data.forEach((c, position) => {
      if (c.id) batch.collection("categories").update(c.id, { name: c.name, color: c.color, position });
      else batch.collection("categories").create({ group: active.id, name: c.name, color: c.color, position });
    });
    await batch.send();
  } catch {
    return { error: "No se han podido guardar las categorías. No se ha cambiado nada." };
  }

  refreshAllScreens();
  return {};
}
