import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { supabaseEnv } from "./env";

/**
 * Service-role client: bypasses RLS. Only for the cron endpoint, which has no
 * signed-in user and must see everyone's reminders and devices.
 */
export function createAdminClient() {
  const { url } = supabaseEnv();
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("Falta SUPABASE_SECRET_KEY (ver .env.example).");
  return createClient<Database, "tareas">(url, key, {
    db: { schema: "tareas" },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
