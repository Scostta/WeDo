// Turns the every-minute tick on (or off) for local development: stores the
// URL of your dev server and CRON_SECRET in the local Supabase Vault, where
// tareas.request_tick() (pg_cron) reads them. Never prints the secret.
// Usage: pnpm cron:local [--off] [--url=http://host.docker.internal:3000/api/cron/tick]
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

const off = process.argv.includes("--off");
const url =
  process.argv.find((a) => a.startsWith("--url="))?.slice(6) ?? "http://host.docker.internal:3000/api/cron/tick";

// Replace whatever was stored before.
let sql = "delete from vault.secrets where name in ('wedo_cron_url', 'wedo_cron_secret');\n";
if (!off) {
  const secret = readFileSync(".env.local", "utf8").match(/^CRON_SECRET=(.+)$/m)?.[1]?.trim();
  if (!secret) {
    console.error("Falta CRON_SECRET en .env.local. Ejecuta antes `pnpm env:local`.");
    process.exit(1);
  }
  const quote = (value) => `$wedo$${value}$wedo$`;
  sql += `select vault.create_secret(${quote(url)}, 'wedo_cron_url');\n`;
  sql += `select vault.create_secret(${quote(secret)}, 'wedo_cron_secret');\n`;
}

execSync("docker exec -i supabase_db_we-do psql -U postgres -v ON_ERROR_STOP=1 -q -1", {
  input: sql,
  stdio: ["pipe", "ignore", "inherit"],
});
console.log(off ? "Reloj local parado." : `Reloj local activo: cada minuto llama a ${url}`);
