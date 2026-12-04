// Turns the every-minute clock on (or off) for local development: stores the
// URL of your dev server and CRON_SECRET in PocketBase's app_config, where the
// `wedo_tick` cron hook (pb/pb_hooks) reads them. Never prints the secret.
// Usage: pnpm cron:local [--off] [--url=http://host.docker.internal:3000/api/cron/tick]
import { existsSync } from "node:fs";
import PocketBase from "pocketbase";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const off = process.argv.includes("--off");
const url =
  process.argv.find((a) => a.startsWith("--url="))?.slice(6) ?? "http://host.docker.internal:3000/api/cron/tick";
const { NEXT_PUBLIC_PB_URL: pbUrl, PB_SERVICE_TOKEN: token, CRON_SECRET: secret } = process.env;
if (!pbUrl || !token || !secret) {
  console.error("Faltan NEXT_PUBLIC_PB_URL, PB_SERVICE_TOKEN o CRON_SECRET en .env.local. Ejecuta antes `pnpm pb:setup`.");
  process.exit(1);
}

const pb = new PocketBase(pbUrl);
pb.autoCancellation(false);
pb.authStore.save(token, null);

async function set(key, value) {
  const found = await pb
    .collection("app_config")
    .getFullList({ filter: pb.filter("key = {:key}", { key }) });
  for (const r of found) await pb.collection("app_config").delete(r.id);
  if (value !== null) await pb.collection("app_config").create({ key, value });
}

await set("cron_url", off ? null : url);
await set("cron_secret", off ? null : secret);
console.log(off ? "Reloj local parado." : `Reloj local activo: cada minuto llama a ${url}`);
