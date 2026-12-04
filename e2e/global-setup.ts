import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

/**
 * The e2e tests have their own copy of the seed: same group, people and
 * categories («Casa», Patricia, Marcos…) but other ids, emails @e2e.test and
 * invite code TEST-E2E2. Before every run, everything @e2e.test is deleted
 * and the copy is created again. The «Casa» you use by hand (@wedo.test) is
 * never touched.
 */
const E2E_SQL = (sql: string) =>
  sql
    .replaceAll("-0000-4000-8000-", "-0000-4000-9000-") // every seed id shares this part
    .replaceAll("@wedo.test", "@e2e.test")
    .replaceAll("CASA-4KQ7", "TEST-E2E2");

const CLEANUP = `
-- Groups created by test users (their tasks, members… go with them), then the users.
-- Also removes leftovers of older runs (e2e-…@wedo.test).
delete from tareas.groups
where created_by in (select id from auth.users where email like '%@e2e.test' or email like 'e2e-%@wedo.test');
delete from auth.users where email like '%@e2e.test' or email like 'e2e-%@wedo.test';
`;

export default function globalSetup() {
  const seed = readFileSync("supabase/seed.sql", "utf8");
  const casa = readFileSync("supabase/seed-casa.sql", "utf8");
  // The DB container is named after `project_id` in supabase/config.jsonc.
  execSync("docker exec -i supabase_db_we-do psql -U postgres -v ON_ERROR_STOP=1 -q -1", {
    input: CLEANUP + E2E_SQL(seed) + E2E_SQL(casa),
    stdio: ["pipe", "ignore", "inherit"],
  });
}
