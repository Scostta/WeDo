import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

/**
 * Puts the seed group «Casa» back as in supabase/seed-casa.sql before every run,
 * so the tests don't depend on what was clicked by hand on the local app.
 * Other groups, users and sessions are left alone.
 */
export default function globalSetup() {
  const sql = readFileSync("supabase/seed-casa.sql", "utf8");
  // The DB container is named after `project_id` in supabase/config.jsonc.
  execSync("docker exec -i supabase_db_we-do psql -U postgres -v ON_ERROR_STOP=1 -q", {
    input: sql,
    stdio: ["pipe", "ignore", "inherit"],
  });
}
