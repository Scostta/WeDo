/**
 * Profile photos (users.avatar): whoever shares a group sees it, only its
 * owner changes it, and nothing else of the user record. Against the local
 * PocketBase, with its own people, deleted at the end.
 */
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import PocketBase from "pocketbase";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const service = new PocketBase(process.env.NEXT_PUBLIC_PB_URL!);
service.autoCancellation(false);
service.authStore.save(process.env.PB_SERVICE_TOKEN!, null);

const run = randomBytes(3).toString("hex");
const users: string[] = [];
let group = "";

type Person = { id: string; pb: PocketBase };
let ana: Person;
let bea: Person;
let dani: Person; // in no group with them

async function person(name: string): Promise<Person> {
  const password = randomBytes(18).toString("base64url");
  const user = await service.collection("users").create({ email: `${name}-${run}@photos.test`, password, passwordConfirm: password });
  users.push(user.id);
  const pb = await service.collection("users").impersonate(user.id, 3600);
  pb.autoCancellation(false);
  return { id: user.id, pb };
}

const status = (promise: Promise<unknown>) =>
  promise.then(
    () => 200,
    (e: { status?: number }) => e.status ?? 0,
  );

// A 1×1 PNG, and something that only says it's one.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
const photo = (bytes: Buffer = PNG, type = "image/png") => {
  const form = new FormData();
  form.append("avatar", new Blob([new Uint8Array(bytes)], { type }), "foto.png");
  return form;
};

beforeAll(async () => {
  [ana, bea, dani] = await Promise.all([person("ana"), person("bea"), person("dani")]);
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const code = Array.from(randomBytes(8), (b, i) => (i === 4 ? "-" : "") + alphabet[b % 31]).join("");
  const g = await service.collection("groups").create({ name: `F-${run}`, invite_code: code, created_by: ana.id });
  group = g.id;
  for (const [p, name] of [
    [ana, "Ana"],
    [bea, "Bea"],
  ] as const) {
    await service
      .collection("group_members")
      .create({ group, user: p.id, role: "member", display_name: name, joined_at: new Date().toISOString() });
  }
});

afterAll(async () => {
  await service.collection("groups").delete(group).catch(() => {});
  for (const id of users) await service.collection("users").delete(id).catch(() => {});
});

describe("profile photos", () => {
  it("I set and remove my own photo", async () => {
    const saved = await ana.pb.collection("users").update(ana.id, photo());
    expect(saved.avatar).toMatch(/\.png$/);
    expect((await ana.pb.collection("users").update(ana.id, { avatar: null })).avatar).toBe("");
  });

  it("whoever shares a group sees it (not the email); someone outside doesn't see me at all", async () => {
    await ana.pb.collection("users").update(ana.id, photo());
    const seen = await bea.pb.collection("users").getOne(ana.id);
    expect(seen.avatar).toMatch(/\.png$/);
    expect(seen.email).toBeFalsy();
    expect(await status(dani.pb.collection("users").getOne(ana.id))).toBe(404);
  });

  it("nobody changes someone else's photo", async () => {
    expect(await status(bea.pb.collection("users").update(ana.id, photo()))).toBe(404);
    expect(await status(dani.pb.collection("users").update(ana.id, photo()))).toBe(404);
  });

  it("only the photo: not the email, name or anything else of my record", async () => {
    for (const body of [{ email: `x-${run}@photos.test` }, { name: "Otro" }, { emailVisibility: true }, { verified: true }]) {
      expect(await status(bea.pb.collection("users").update(bea.id, body)), JSON.stringify(body)).not.toBe(200);
    }
  });

  it("only images: no SVG, and not a file that only says it's one", async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    expect(await status(bea.pb.collection("users").update(bea.id, photo(svg, "image/svg+xml")))).toBe(400);
    expect(await status(bea.pb.collection("users").update(bea.id, photo(Buffer.from("not an image"), "image/png")))).toBe(400);
  });
});
