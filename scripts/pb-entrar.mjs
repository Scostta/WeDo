// Prints a one-time link (10 minutes) to sign in locally as someone of the
// example «Casa» (@wedo.test): there is no email login any more.
// Usage: pnpm pb:entrar [patricia|marcos|lucia|andres]
import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import PocketBase from "pocketbase";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const name = (process.argv[2] ?? "patricia").toLowerCase();
const pb = new PocketBase(process.env.NEXT_PUBLIC_PB_URL);
pb.authStore.save(process.env.PB_SERVICE_TOKEN ?? "", null);

let user;
try {
  user = await pb.collection("users").getFirstListItem(pb.filter("email = {:email}", { email: `${name}@wedo.test` }));
} catch {
  console.error(`No existe ${name}@wedo.test. ¿Has ejecutado «pnpm pb:setup»?`);
  process.exit(1);
}

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const code = Array.from(randomBytes(8), (b, i) => (i === 4 ? "-" : "") + ALPHABET[b % ALPHABET.length]).join("");
await pb.collection("device_links").create({ user: user.id, code_hash: createHash("sha256").update(code).digest("hex") });
console.log(`Abre en los próximos 10 minutos (sirve una vez):\nhttp://localhost:3000/dispositivo/${code}`);
