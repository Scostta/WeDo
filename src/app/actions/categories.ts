"use server";

import { z } from "zod";
import { CATEGORY_COLORS } from "@/lib/colors";
import { getActiveGroup } from "@/lib/groups";
import { refreshAllScreens } from "@/lib/revalidate";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "./tasks";

const categoriesSchema = z
  .array(
    z.object({
      id: z.uuid().optional(), // missing: new category
      name: z.string().trim().min(1, "Ponle nombre a cada categoría.").max(40, "Máximo 40 letras."),
      color: z.enum(CATEGORY_COLORS),
    }),
  )
  .max(30, "Como mucho 30 categorías.");

export type CategoryInput = z.input<typeof categoriesSchema>[number];

/**
 * Saves the whole list from the category editor in one transaction
 * (tareas.save_categories): categories that are gone are deleted (their tasks
 * go to «Sin categoría»), the rest updated and the new ones created, in order.
 */
export async function saveCategories(list: CategoryInput[]): Promise<ActionResult> {
  const input = categoriesSchema.safeParse(list);
  if (!input.success) return { error: input.error.issues[0]?.message ?? "Revisa las categorías." };

  const { active } = await getActiveGroup();
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_categories", {
    p_group_id: active.id,
    p_categories: input.data,
  });
  if (error) return { error: "No se han podido guardar las categorías. No se ha cambiado nada." };

  refreshAllScreens();
  return {};
}
