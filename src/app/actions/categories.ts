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
 * Saves the whole list from the category editor: deletes the ones that are
 * gone (their tasks go to «Sin categoría»), updates the rest and creates the
 * new ones, keeping the list order. Not atomic; the screens reload from the DB.
 */
export async function saveCategories(list: CategoryInput[]): Promise<ActionResult> {
  const input = categoriesSchema.safeParse(list);
  if (!input.success) return { error: input.error.issues[0]?.message ?? "Revisa las categorías." };

  const { active } = await getActiveGroup();
  const supabase = await createClient();
  const existing = await supabase.from("categories").select("id").eq("group_id", active.id);
  if (existing.error) return { error: "No se han podido guardar las categorías." };

  const keep = new Set(input.data.flatMap((c) => (c.id ? [c.id] : [])));
  const gone = existing.data.map((c) => c.id).filter((id) => !keep.has(id));

  const results = await Promise.all([
    gone.length > 0 ? supabase.from("categories").delete().in("id", gone) : null,
    ...input.data.map((c, position) =>
      c.id
        ? supabase
            .from("categories")
            .update({ name: c.name, color: c.color, position })
            .eq("id", c.id)
            .eq("group_id", active.id)
        : supabase.from("categories").insert({ group_id: active.id, name: c.name, color: c.color, position }),
    ),
  ]);

  refreshAllScreens();
  if (results.some((r) => r?.error)) return { error: "Algunos cambios no se han guardado. Revisa la lista." };
  return {};
}
