"use server";

import { revalidatePath } from "next/cache";
import { getUser } from "@/lib/auth";
import { revokeConnection } from "@/lib/oauth/server";
import { pbId } from "@/lib/pb/ids";

/** Ajustes › Conexiones › «Desconectar»: that app can't use my account any more. */
export async function disconnectApp(grantId: string): Promise<{ error?: string }> {
  if (!pbId.safeParse(grantId).success) return { error: "No se ha podido desconectar." };
  const user = await getUser();
  try {
    await revokeConnection(user.id, grantId);
  } catch {
    return { error: "No se ha podido desconectar. Vuelve a probar." };
  }
  revalidatePath("/ajustes");
  return {};
}
