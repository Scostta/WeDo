// Fills .env.local for local development. Only adds the keys that are missing
// (never overwrites, never prints values): Supabase from `supabase status`,
// a random CRON_SECRET and a VAPID key pair for Web Push.
// Usage: pnpm env:local
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";

const webpush = createRequire(import.meta.url)("web-push"); // CommonJS package

const FILE = ".env.local";
const present = new Set(
  existsSync(FILE)
    ? readFileSync(FILE, "utf8")
        .split(/\r?\n/)
        .map((line) => line.match(/^([A-Z_][A-Z0-9_]*)=/)?.[1])
        .filter(Boolean)
    : [],
);

let status = null;
const supabase = () => {
  if (!status) {
    const out = execSync("pnpm exec supabase status -o env", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    status = Object.fromEntries(
      out
        .split(/\r?\n/)
        .map((l) => l.match(/^([A-Z_]+)="?(.*?)"?$/))
        .filter(Boolean)
        .map((m) => [m[1], m[2]]),
    );
  }
  return status;
};

let vapid = null;
const keys = () => (vapid ??= webpush.generateVAPIDKeys());

const sources = {
  NEXT_PUBLIC_SUPABASE_URL: () => supabase().API_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: () => supabase().PUBLISHABLE_KEY,
  SUPABASE_SECRET_KEY: () => supabase().SECRET_KEY,
  CRON_SECRET: () => randomBytes(32).toString("hex"),
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: () => keys().publicKey,
  VAPID_PRIVATE_KEY: () => keys().privateKey,
  VAPID_SUBJECT: () => "mailto:avisos@wedo.invalid",
};

// A VAPID pair only works together.
if (present.has("NEXT_PUBLIC_VAPID_PUBLIC_KEY") !== present.has("VAPID_PRIVATE_KEY")) {
  console.error("Falta una de las dos claves VAPID en .env.local. Quita la otra a mano y vuelve a ejecutar.");
  process.exit(1);
}

const added = [];
for (const [name, value] of Object.entries(sources)) {
  if (present.has(name)) continue;
  const v = value();
  if (!v) {
    console.error(`No encuentro ${name}. ¿Está Supabase arrancado (pnpm supabase start)?`);
    process.exit(1);
  }
  const needsNewline = existsSync(FILE) && !readFileSync(FILE, "utf8").endsWith("\n");
  appendFileSync(FILE, `${needsNewline ? "\n" : ""}${name}=${v}\n`);
  added.push(name);
}
console.log(added.length ? `Añadido a .env.local: ${added.join(", ")}` : ".env.local ya tiene todo.");
