"use server";

import { z } from "zod";
import type { BoardCategory } from "@/lib/board";
import { CATEGORY_COLORS, pickCategoryColor, type CategoryColor } from "@/lib/colors";
import { getActiveGroup } from "@/lib/groups";
import { pbId } from "@/lib/pb/ids";
import { createClient } from "@/lib/pb/server";
import type { CategoryRecord } from "@/lib/pb/types";
import { refreshAllScreens } from "@/lib/revalidate";
import type { ActionResult } from "./tasks";

const MAX_CATEGORIES = 30;
const nameSchema = z.string().trim().min(1, "Ponle nombre a cada categoría.").max(40, "Máximo 40 letras.");

const categoriesSchema = z
  .array(
    z.object({
      id: pbId.optional(), // missing: new category
      name: nameSchema,
      color: z.enum(CATEGORY_COLORS),
    }),
  )
  .max(MAX_CATEGORIES, `Como mucho ${MAX_CATEGORIES} categorías.`);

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

const sameName = (a: string, b: string) => a.localeCompare(b, "es", { sensitivity: "base" }) === 0;

/**
 * Creates one category from the task pickers, with a random color not used
 * yet in the group, at the end of the list. If one with that name already
 * exists (ignoring accents and case), that one is returned instead.
 */
export async function createCategory(name: string): Promise<{ error?: string; category?: BoardCategory }> {
  const input = nameSchema.safeParse(name);
  if (!input.success) return { error: input.error.issues[0]?.message ?? "Revisa el nombre." };

  const { active } = await getActiveGroup();
  const pb = await createClient();
  let category: BoardCategory;
  try {
    const existing = await pb.collection("categories").getFullList<CategoryRecord>({
      filter: pb.filter("group = {:group}", { group: active.id }),
    });
    const same = existing.find((c) => sameName(c.name, input.data));
    if (same) return { category: { id: same.id, name: same.name, color: same.color as CategoryColor } };
    if (existing.length >= MAX_CATEGORIES) return { error: `Como mucho ${MAX_CATEGORIES} categorías.` };

    const color = pickCategoryColor(existing.map((c) => c.color as CategoryColor));
    const position = Math.max(-1, ...existing.map((c) => c.position)) + 1;
    const created = await pb
      .collection("categories")
      .create<CategoryRecord>({ group: active.id, name: input.data, color, position });
    category = { id: created.id, name: created.name, color };
  } catch {
    return { error: "No se ha podido crear la categoría. Vuelve a probar." };
  }

  refreshAllScreens();
  return { category };
}
