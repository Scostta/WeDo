/**
 * Participants without email: the routes in pb_hooks that hand out
 * participants and sessions (claim, merge, release, device codes) and the
 * new rules. Against the local PocketBase, with its own data, deleted at the end.
 */
import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import PocketBase from "pocketbase";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const URL = process.env.NEXT_PUBLIC_PB_URL!;
const service = new PocketBase(URL);
service.autoCancellation(false);
service.authStore.save(process.env.PB_SERVICE_TOKEN!, null);

const run = randomBytes(3).toString("hex");
const users: string[] = [];
const groups: string[] = [];

async function guest(name: string) {
  const password = randomBytes(18).toString("base64url");
  const user = await service
    .collection("users")
    .create({ email: `${name}-${run}@guests.test`, password, passwordConfirm: password });
  users.push(user.id);
  return user.id;
}

const code = () => {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  return Array.from(randomBytes(8), (b, i) => (i === 4 ? "-" : "") + alphabet[b % 31]).join("");
};

/** A group with an admin who is in and some free participants. */
async function group(admin: string, free: string[]) {
  const g = await service.collection("groups").create({ name: `G-${run}`, invite_code: code(), created_by: admin });
  groups.push(g.id);
  await service
    .collection("group_members")
    .create({ group: g.id, user: admin, role: "admin", display_name: "Admin", joined_at: new Date().toISOString() });
  const members: Record<string, { member: string; user: string }> = {};
  for (const name of free) {
    const user = await guest(name);
    const m = await service.collection("group_members").create({ group: g.id, user, role: "member", display_name: name });
    members[name] = { member: m.id, user };
  }
  return { id: g.id, members };
}

function post<T = Record<string, string>>(path: string, body: unknown, client = service) {
  return client.send<T>(path, { method: "POST", body });
}

function as(token: string) {
  const pb = new PocketBase(URL);
  pb.autoCancellation(false);
  pb.authStore.save(token, null);
  return pb;
}

let admin = "";

beforeAll(async () => {
  admin = await guest("admin");
});

afterAll(async () => {
  for (const g of groups) await service.collection("groups").delete(g).catch(() => {});
  for (const u of users) await service.collection("users").delete(u).catch(() => {});
});

describe("sessions", () => {
  it("the service account gets a renewable token for a person", async () => {
    const { token } = await post("/api/wedo/token", { user: admin });
    const pb = as(token!);
    await pb.collection("users").authRefresh();
    expect(pb.authStore.record?.id).toBe(admin);
  });

  it("nobody else can call the routes", async () => {
    const { token } = await post("/api/wedo/token", { user: admin });
    for (const path of ["/api/wedo/token", "/api/wedo/claim", "/api/wedo/release", "/api/wedo/device-link"]) {
      await expect(post(path, { user: admin }, as(token!))).rejects.toMatchObject({ status: expect.any(Number) });
      await expect(post(path, { user: admin }, new PocketBase(URL))).rejects.toMatchObject({ status: expect.any(Number) });
    }
  });
});

describe("taking a participant", () => {
  it("a free participant becomes this device; then it's taken", async () => {
    const g = await group(admin, ["Marcos"]);
    const { member, user } = g.members.Marcos!;
    const res = await post("/api/wedo/claim", { member });
    expect(res.user).toBe(user);
    const marcos = as(res.token!);
    expect((await marcos.collection("groups").getFullList()).map((x) => x.id)).toEqual([g.id]);
    expect((await service.collection("group_members").getOne(member)).joined_at).not.toBe("");

    await expect(post("/api/wedo/claim", { member })).rejects.toMatchObject({ status: 409 });
  });

  it("someone already signed in absorbs the participant: tasks, comments and notifications", async () => {
    const g = await group(admin, ["Lucia"]);
    const { member, user: placeholder } = g.members.Lucia!;
    const task = await service
      .collection("tasks")
      .create({ group: g.id, title: "Pan", assignee: placeholder, created_by: placeholder, remind_minutes: -1 });
    await service.collection("task_comments").create({ task: task.id, user: placeholder, body: "Voy" });
    await service.collection("notifications").create({ user: placeholder, group: g.id, type: "assigned", task: task.id });

    const me = await guest("me");
    const res = await post("/api/wedo/claim", { member, into: me });
    expect(res.user).toBe(me);
    expect(res.token).toBeUndefined();

    const moved = await service.collection("tasks").getOne(task.id);
    expect([moved.assignee, moved.created_by]).toEqual([me, me]);
    expect((await service.collection("task_comments").getFullList({ filter: `task = "${task.id}"` }))[0]!.user).toBe(me);
    expect(await service.collection("notifications").getFullList({ filter: `user = "${me}"` })).toHaveLength(1);
    const row = await service.collection("group_members").getOne(member);
    expect(row.user).toBe(me);
    expect(row.joined_at).not.toBe("");
    await expect(service.collection("users").getOne(placeholder)).rejects.toMatchObject({ status: 404 });
  });

  it("can't absorb a participant into someone already in the group", async () => {
    const g = await group(admin, ["Hugo"]);
    await expect(post("/api/wedo/claim", { member: g.members.Hugo!.member, into: admin })).rejects.toMatchObject({
      status: 409,
    });
  });
});

describe("«Ha cambiado de móvil»", () => {
  it("frees the participant in that group only, with their data, on a new user", async () => {
    const g = await group(admin, ["Eva"]);
    const { member } = g.members.Eva!;
    const { user: eva } = await post("/api/wedo/claim", { member });
    const other = await group(eva!, []);
    const task = await service
      .collection("tasks")
      .create({ group: g.id, title: "Basura", assignee: eva, created_by: admin, remind_minutes: -1 });

    const fresh = await guest("fresh");
    await post("/api/wedo/release", { member, guest: fresh });

    const row = await service.collection("group_members").getOne(member);
    expect([row.user, row.joined_at]).toEqual([fresh, ""]);
    expect((await service.collection("tasks").getOne(task.id)).assignee).toBe(fresh);
    // Eva keeps her other group; taking her place here gives nothing of it.
    expect(await service.collection("group_members").getFullList({ filter: `user = "${eva}"` })).toHaveLength(1);
    const { token } = await post("/api/wedo/claim", { member });
    expect((await as(token!).collection("groups").getFullList()).map((x) => x.id)).toEqual([g.id]);
    expect(other.id).not.toBe(g.id);
  });

  it("the new user must be in no group", async () => {
    const g = await group(admin, ["Ivan"]);
    await post("/api/wedo/claim", { member: g.members.Ivan!.member });
    await expect(post("/api/wedo/release", { member: g.members.Ivan!.member, guest: admin })).rejects.toMatchObject({
      status: 400,
    });
  });
});

describe("device codes", () => {
  const hash = (c: string) => createHash("sha256").update(c).digest("hex");

  it("work once, before they expire", async () => {
    const c = randomBytes(8).toString("hex");
    await service.collection("device_links").create({
      user: admin,
      code_hash: hash(c),
      expires_at: new Date(Date.now() + 600_000).toISOString(),
    });
    const res = await post("/api/wedo/device-link", { codeHash: hash(c) });
    expect(res.user).toBe(admin);
    expect(as(res.token!).authStore.isValid).toBe(true);
    await expect(post("/api/wedo/device-link", { codeHash: hash(c) })).rejects.toMatchObject({ status: 404 });
  });

  it("an expired or unknown code doesn't work", async () => {
    const c = randomBytes(8).toString("hex");
    await service.collection("device_links").create({
      user: admin,
      code_hash: hash(c),
      expires_at: new Date(Date.now() - 1000).toISOString(),
    });
    await expect(post("/api/wedo/device-link", { codeHash: hash(c) })).rejects.toMatchObject({ status: 404 });
    await expect(post("/api/wedo/device-link", { codeHash: hash("nope") })).rejects.toMatchObject({ status: 404 });
  });

  it("are not readable through the API, even your own", async () => {
    const { token } = await post("/api/wedo/token", { user: admin });
    await expect(as(token!).collection("device_links").getFullList()).rejects.toMatchObject({
      status: expect.any(Number),
    });
  });
});

describe("rules", () => {
  it("a member can't mark themselves or others as joined", async () => {
    const g = await group(admin, ["Olga"]);
    const { token } = await post("/api/wedo/token", { user: admin });
    const pb = as(token!);
    const [mine] = await pb.collection("group_members").getFullList({ filter: `user = "${admin}" && group = "${g.id}"` });
    await expect(pb.collection("group_members").update(mine!.id, { joined_at: "" })).rejects.toMatchObject({
      status: expect.any(Number),
    });
    await expect(
      pb.collection("group_members").update(g.members.Olga!.member, { joined_at: new Date().toISOString() }),
    ).rejects.toMatchObject({ status: expect.any(Number) });
  });
});
