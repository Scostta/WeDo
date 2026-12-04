import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/lib/database.types";
import { supabaseEnv } from "./env";

let client: ReturnType<typeof createBrowserClient<Database, "tareas">> | undefined;

/** Browser client, used only for Realtime. Data changes go through Server Actions. */
export function createClient() {
  if (!client) {
    const { url, key } = supabaseEnv();
    client = createBrowserClient<Database, "tareas">(url, key, { db: { schema: "tareas" } });
  }
  return client;
}
