// Writes .env.local from the running local Supabase stack. Never prints the values.
// Usage: pnpm env:local [--force]
import { execSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";

if (existsSync(".env.local") && !process.argv.includes("--force")) {
  console.log(".env.local ya existe. Usa `pnpm env:local --force` para regenerarlo.");
  process.exit(0);
}

const out = execSync("pnpm exec supabase status -o env", {
  encoding: "utf8",
  stdio: ["ignore", "pipe", "ignore"],
});
const vars = Object.fromEntries(
  out
    .split(/\r?\n/)
    .map((line) => line.match(/^([A-Z_]+)="?(.*?)"?$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2]]),
);

if (!vars.API_URL || !vars.PUBLISHABLE_KEY) {
  console.error("No encuentro API_URL o PUBLISHABLE_KEY. ¿Está Supabase arrancado (`pnpm supabase start`)?");
  process.exit(1);
}

writeFileSync(
  ".env.local",
  `NEXT_PUBLIC_SUPABASE_URL=${vars.API_URL}\nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${vars.PUBLISHABLE_KEY}\n`,
);
console.log(".env.local creado con los datos de Supabase local.");
