"use server";

import { z } from "zod";
import { getUser } from "@/lib/auth";
import { createClient } from "@/lib/pb/server";
import { refreshAllScreens } from "@/lib/revalidate";
import type { ActionResult } from "./tasks";

/** What the browser sends (toProfilePhoto: a 256 px JPEG); PocketBase checks it again (1 MB, JPEG/PNG/WebP). */
const photoSchema = z
  .instanceof(File)
  .refine((f) => f.size > 0 && f.size <= 1024 * 1024, "too big")
  .refine((f) => ["image/jpeg", "image/png", "image/webp"].includes(f.type), "not an image");

const PHOTO_ERROR = "No se ha podido guardar la foto. Prueba con otra.";

/** My profile photo, for all my groups. Only I change mine (users' update rule). */
export async function setPhoto(form: FormData): Promise<ActionResult> {
  const input = photoSchema.safeParse(form.get("photo"));
  if (!input.success) return { error: PHOTO_ERROR };
  // Outside the try: its redirect to /bienvenida must not become an error message.
  const [pb, user] = await Promise.all([createClient(), getUser()]);
  try {
    const body = new FormData();
    body.append("avatar", input.data, "foto.jpg");
    await pb.collection("users").update(user.id, body);
  } catch {
    return { error: PHOTO_ERROR };
  }
  refreshAllScreens();
  return {};
}

/** Back to my initial. */
export async function removePhoto(): Promise<ActionResult> {
  const [pb, user] = await Promise.all([createClient(), getUser()]);
  try {
    await pb.collection("users").update(user.id, { avatar: null });
  } catch {
    return { error: "No se ha podido quitar la foto. Vuelve a probar." };
  }
  refreshAllScreens();
  return {};
}
