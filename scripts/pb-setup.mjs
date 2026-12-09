// Prepares the local PocketBase (docker compose) for development. Safe to run
// again: it never deletes data and never prints secret values.
// - service account (superuser service@wedo.local) and its token in .env.local
// - the rest of .env.local that's missing (CRON_SECRET, VAPID keys…)
// - app URL http://localhost:3000 (no email: people come in with links and codes)
// - the example group «Casa» (@wedo.test), only if it doesn't exist yet;
//   `--reset-casa` puts back its example categories and tasks (asks nothing: use with care).
// Usage: pnpm pb:setup [--reset-casa]
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import PocketBase from "pocketbase";
import { CASA, seedContent, seedGroup, seedRewards } from "../pb/seed.mjs";

const FILE = ".env.local";
const PB_URL = "http://127.0.0.1:8099";
const APP_URL = "http://localhost:3000";
const SERVICE_EMAIL = "service@wedo.local";
const OBSOLETE = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY"];

// --- .env.local (names only on screen) ---
const lines = existsSync(FILE) ? readFileSync(FILE, "utf8").split(/\r?\n/) : [];
const env = new Map(
  lines.map((l) => l.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/)).filter(Boolean).map((m) => [m[1], m[2]]),
);
const changed = [];
function setEnv(name, value) {
  env.set(name, value);
  changed.push(name);
}
function saveEnv() {
  const kept = lines.filter((l) => {
    const name = l.match(/^([A-Z_][A-Z0-9_]*)=/)?.[1];
    return !name || (env.has(name) && !OBSOLETE.includes(name));
  });
  const written = new Set(kept.map((l) => l.match(/^([A-Z_][A-Z0-9_]*)=/)?.[1]).filter(Boolean));
  const out = kept.map((l) => {
    const name = l.match(/^([A-Z_][A-Z0-9_]*)=/)?.[1];
    return name ? `${name}=${env.get(name)}` : l;
  });
  for (const [name, value] of env) if (!written.has(name) && !OBSOLETE.includes(name)) out.push(`${name}=${value}`);
  writeFileSync(FILE, `${out.join("\n").replace(/\n+$/, "")}\n`);
}

// --- PocketBase up? ---
async function waitHealthy() {
  for (let i = 0; i < 30; i++) {
    try {
      if ((await fetch(`${PB_URL}/api/health`)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 1000));
  }
  console.error(`PocketBase no responde en ${PB_URL}. ¿Lo has arrancado con «pnpm pb:start»?`);
  process.exit(1);
}
await waitHealthy();

// --- service token ---
async function validServiceToken(token) {
  if (!token) return false;
  const res = await fetch(`${PB_URL}/api/settings`, { headers: { Authorization: token } });
  return res.ok;
}
if (!(await validServiceToken(env.get("PB_SERVICE_TOKEN")))) {
  const password = randomBytes(24).toString("base64url");
  execFileSync(
    "docker",
    ["compose", "exec", "-T", "pocketbase", "/pb/pocketbase", "superuser", "upsert", SERVICE_EMAIL, password, "--dir=/pb/pb_data"],
    { stdio: "ignore", env: { ...process.env, MSYS_NO_PATHCONV: "1" } },
  );
  const admin = new PocketBase(PB_URL);
  await admin.collection("_superusers").authWithPassword(SERVICE_EMAIL, password);
  const service = await admin.collection("_superusers").impersonate(admin.authStore.record.id, 365 * 24 * 60 * 60);
  setEnv("PB_SERVICE_TOKEN", service.authStore.token);
}

// --- the rest of .env.local ---
const webpush = createRequire(import.meta.url)("web-push");
let vapid = null;
const keys = () => (vapid ??= webpush.generateVAPIDKeys());
const defaults = {
  NEXT_PUBLIC_PB_URL: () => PB_URL,
  CRON_SECRET: () => randomBytes(32).toString("hex"),
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: () => keys().publicKey,
  VAPID_PRIVATE_KEY: () => keys().privateKey,
  VAPID_SUBJECT: () => "mailto:avisos@wedo.invalid",
};
if (env.has("NEXT_PUBLIC_VAPID_PUBLIC_KEY") !== env.has("VAPID_PRIVATE_KEY")) {
  console.error("Falta una de las dos claves VAPID en .env.local. Quita la otra a mano y vuelve a ejecutar.");
  process.exit(1);
}
for (const [name, value] of Object.entries(defaults)) if (!env.has(name)) setEnv(name, value());
const removed = OBSOLETE.filter((name) => env.has(name));
saveEnv();

// --- settings: the dev server's URL (no email is sent any more) ---
const pb = new PocketBase(PB_URL);
pb.autoCancellation(false);
pb.authStore.save(env.get("PB_SERVICE_TOKEN"), null);
await pb.settings.update({
  meta: { appName: "WeDo", appURL: APP_URL },
});

// --- example group ---
const { created } = await seedGroup(pb, CASA);
const resetCasa = process.argv.includes("--reset-casa");
if (created || resetCasa) await seedContent(pb, CASA);
// Example rewards and points: only what's missing.
await seedRewards(pb, CASA);

console.log(changed.length ? `.env.local: añadido o renovado ${changed.join(", ")}` : ".env.local ya tenía todo.");
if (removed.length) console.log(`.env.local: quitado lo de Supabase (${removed.join(", ")})`);
console.log(
  created
    ? "«Casa» creada con sus tareas de ejemplo (patricia@wedo.test, marcos@, lucia@, andres@)."
    : resetCasa
      ? "«Casa»: categorías y tareas de ejemplo repuestas."
      : "«Casa» ya existía: no se han tocado sus tareas.",
);
console.log("Premios y puntos de ejemplo: creados los que faltaban.");
console.log(`Para entrar a mano como alguien de «Casa»: pnpm pb:entrar patricia (o marcos, lucia, andres).
Panel: ${PB_URL}/_/ (crea tu usuario con
  docker compose exec pocketbase /pb/pocketbase superuser upsert TU_CORREO TU_CLAVE --dir=/pb/pb_data)`);
