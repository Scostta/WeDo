/**
 * Rewards and points (docs/premios.md): API rules, the hooks that give and
 * take points, and the redeem / deliver / cancel routes. Against the local
 * PocketBase, with its own people and groups, deleted at the end.
 */
import { randomBytes } from "node:crypto";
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

type Person = { id: string; pb: PocketBase };
let ana: Person; // admin
let bea: Person;
let carla: Person;
let dani: Person; // not in the group
let g = "";

async function person(name: string): Promise<Person> {
  const password = randomBytes(18).toString("base64url");
  const user = await service
    .collection("users")
    .create({ email: `${name}-${run}@rewards.test`, password, passwordConfirm: password });
  users.push(user.id);
  const pb = await service.collection("users").impersonate(user.id, 3600);
  pb.autoCancellation(false);
  return { id: user.id, pb };
}

const code = () => {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  return Array.from(randomBytes(8), (b, i) => (i === 4 ? "-" : "") + alphabet[b % 31]).join("");
};

async function newGroup(members: [Person, "admin" | "member"][]) {
  const group = await service.collection("groups").create({ name: `R-${run}`, invite_code: code(), created_by: members[0]![0].id });
  groups.push(group.id);
  for (const [p, role] of members) {
    await service.collection("group_members").create({
      group: group.id,
      user: p.id,
      role,
      display_name: p === ana ? "Ana" : p === bea ? "Bea" : p === carla ? "Carla" : "Dani",
      joined_at: new Date().toISOString(),
    });
  }
  return group.id;
}

/** My balance in a group: my own events (the group's members see everyone's). */
async function balance(p: Person, group = g) {
  const events = await p.pb
    .collection("point_events")
    .getFullList({ filter: `group = "${group}" && user = "${p.id}"`, fields: "delta" });
  return events.reduce((sum, e) => sum + (e.delta as number), 0);
}

/** Points straight into someone's balance (as an «adjust», by the service account). */
async function give(p: Person, delta: number, group = g) {
  await service.collection("point_events").create({ group, user: p.id, delta, reason: "adjust" });
}

async function task(assignee: Person, points?: number) {
  return service.collection("tasks").create({
    group: g,
    title: `T-${randomBytes(2).toString("hex")}`,
    assignee: assignee.id,
    created_by: ana.id,
    remind_minutes: -1,
    ...(points ? { points } : {}),
  });
}

const done = (p: Person, id: string, isDone = true) =>
  p.pb.collection("tasks").update(id, { done_at: isDone ? new Date().toISOString() : "" });

async function reward(by: Person, fields: Record<string, unknown> = {}) {
  return by.pb.collection("rewards").create({
    group: g,
    title: "Cine",
    cost: 10,
    color: "amber",
    created_by: by.id,
    repeatable: true,
    ...fields,
  });
}

const redeem = (p: Person, rewardId: string) =>
  p.pb.send<{ redemption: string; balance: number }>(`/api/wedo/rewards/${rewardId}/redeem`, { method: "POST" });
const deliver = (p: Person, id: string) => p.pb.send(`/api/wedo/redemptions/${id}/deliver`, { method: "POST" });
const cancel = (p: Person, id: string) =>
  p.pb.send<{ balance: number }>(`/api/wedo/redemptions/${id}/cancel`, { method: "POST" });

const status = (promise: Promise<unknown>) =>
  promise.then(
    () => 200,
    (e: { status?: number }) => e.status ?? 0,
  );

beforeAll(async () => {
  [ana, bea, carla, dani] = await Promise.all([person("ana"), person("bea"), person("carla"), person("dani")]);
  g = await newGroup([
    [ana, "admin"],
    [bea, "member"],
    [carla, "member"],
  ]);
});

afterAll(async () => {
  for (const id of groups) await service.collection("groups").delete(id).catch(() => {});
  for (const id of users) await service.collection("users").delete(id).catch(() => {});
});

describe("the ledger is the group's and read-only", () => {
  it("nobody creates, edits or deletes point events or redemptions through the API", async () => {
    expect(await status(bea.pb.collection("point_events").create({ group: g, user: bea.id, delta: 50, reason: "adjust" }))).not.toBe(200);
    await give(bea, 1);
    const [mine] = await bea.pb.collection("point_events").getFullList({ filter: `group = "${g}" && user = "${bea.id}"` });
    expect(await status(bea.pb.collection("point_events").update(mine!.id, { delta: 99 }))).not.toBe(200);
    expect(await status(bea.pb.collection("point_events").delete(mine!.id))).not.toBe(200);

    expect(
      await status(
        bea.pb.collection("reward_redemptions").create({ group: g, user: bea.id, title: "x", cost: 5, status: "delivered" }),
      ),
    ).not.toBe(200);
  });

  it("a member sees the group's point events; someone outside the group sees none", async () => {
    await give(ana, 7);
    const [anas] = await service.collection("point_events").getFullList({ filter: `user = "${ana.id}" && group = "${g}"` });
    const seen = await bea.pb.collection("point_events").getFullList({ filter: `group = "${g}"` });
    expect(seen.some((e) => e.user === ana.id)).toBe(true);
    expect((await bea.pb.collection("point_events").getOne(anas!.id)).user).toBe(ana.id);

    expect(await dani.pb.collection("point_events").getFullList({ filter: `group = "${g}"` })).toEqual([]);
    expect(await status(dani.pb.collection("point_events").getOne(anas!.id))).toBe(404);
  });

  it("my balance is only mine, though I see everyone's events", async () => {
    const before = await balance(bea);
    await give(ana, 5);
    await give(carla, 3);
    expect(await balance(bea)).toBe(before);
    await give(bea, 2);
    expect(await balance(bea)).toBe(before + 2);
  });
});

describe("points for tasks", () => {
  it("completing gives the task's points to its assignee; undoing takes exactly them back", async () => {
    const start = await balance(bea);
    const t = await task(bea, 3);
    // Ana marks Bea's task: the points are Bea's.
    await done(ana, t.id);
    expect(await balance(bea)).toBe(start + 3);
    await done(ana, t.id, false);
    expect(await balance(bea)).toBe(start);
    await done(bea, t.id);
    await done(bea, t.id, false);
    await done(bea, t.id);
    expect(await balance(bea)).toBe(start + 3);
  });

  it("points are 1 by default, and only 1, 3 or 5", async () => {
    expect((await task(carla)).points).toBe(1);
    expect(await status(task(carla, 2))).toBe(400);
    const t = await task(carla, 5);
    expect(await status(carla.pb.collection("tasks").update(t.id, { points: 4 }))).toBe(400);
  });

  it("a done task can't change its points or assignee until it's pending again", async () => {
    const t = await task(carla, 1);
    await done(carla, t.id);
    expect(await status(carla.pb.collection("tasks").update(t.id, { points: 5 }))).toBe(400);
    expect(await status(carla.pb.collection("tasks").update(t.id, { assignee: bea.id }))).toBe(400);
    await done(carla, t.id, false);
    await carla.pb.collection("tasks").update(t.id, { points: 5 });
  });

  it("an unassigned task becomes whoever completes it, with its points", async () => {
    // Anyone in the group creates it, or leaves one of theirs unassigned.
    const t = await bea.pb
      .collection("tasks")
      .create({ group: g, title: "Para quien pueda", created_by: bea.id, points: 3, remind_minutes: -1 });
    expect(t.assignee).toBe("");
    const other = await task(bea);
    expect((await bea.pb.collection("tasks").update(other.id, { assignee: "" })).assignee).toBe("");

    const start = await balance(carla);
    expect((await done(carla, t.id)).assignee).toBe(carla.id);
    expect(await balance(carla)).toBe(start + 3);
    // Undoing takes the points back; it stays Carla's.
    expect((await done(carla, t.id, false)).assignee).toBe(carla.id);
    expect(await balance(carla)).toBe(start);
  });

  it("deleting a done task keeps its points", async () => {
    const start = await balance(carla);
    const t = await task(carla, 5);
    await done(carla, t.id);
    await carla.pb.collection("tasks").delete(t.id);
    expect(await balance(carla)).toBe(start + 5);
    const events = await carla.pb.collection("point_events").getFullList({ filter: `reason = "task_done"` });
    expect(events.some((e) => e.task === t.id)).toBe(false);
  });
});

describe("rewards", () => {
  it("cost from 5 to 100 in steps of 5; «only for» someone of the group", async () => {
    for (const cost of [0, 3, 12, 105]) expect(await status(reward(bea, { cost })), String(cost)).toBe(400);
    expect(await status(reward(bea, { only_for: dani.id }))).toBe(400);
    expect((await reward(bea, { cost: 100, only_for: carla.id })).cost).toBe(100);
  });

  it("the price: only whoever proposed it or an admin, and the group is told", async () => {
    const r = await reward(bea, { cost: 20 });
    expect(await status(carla.pb.collection("rewards").update(r.id, { cost: 5 }))).toBe(403);
    // Anyone can still fix its title.
    await carla.pb.collection("rewards").update(r.id, { title: "Cine con palomitas" });
    await bea.pb.collection("rewards").update(r.id, { cost: 25 });
    await ana.pb.collection("rewards").update(r.id, { cost: 30 });

    const told = await carla.pb.collection("notifications").getFullList({ filter: `type = "reward_price_changed"` });
    const about = told.filter((n) => (n.payload as { rewardId: string }).rewardId === r.id);
    expect(about.map((n) => (n.payload as { newCost: number }).newCost).sort()).toEqual([25, 30]);
    expect(about[0]!.payload).toMatchObject({ title: "Cine con palomitas", oldCost: 20, newCost: 25, by: "Bea" });
    // Nobody is told about their own change.
    const own = await bea.pb.collection("notifications").getFullList({ filter: `type = "reward_price_changed"` });
    expect(own.filter((n) => (n.payload as { newCost: number }).newCost === 25)).toEqual([]);
  });

  it("deleting: only whoever proposed it or an admin; nobody unarchives one by hand", async () => {
    const r = await reward(bea);
    expect(await status(carla.pb.collection("rewards").delete(r.id))).toBe(403);
    expect(await status(bea.pb.collection("rewards").update(r.id, { archived: true }))).not.toBe(200);
    await bea.pb.collection("rewards").delete(r.id);
    const r2 = await reward(bea);
    await ana.pb.collection("rewards").delete(r2.id);
  });

  it("outsiders don't see or touch a group's rewards", async () => {
    const r = await reward(bea);
    expect(await status(dani.pb.collection("rewards").getOne(r.id))).toBe(404);
    expect(await status(redeem(dani, r.id))).toBe(404);
  });
});

describe("redeeming", () => {
  it("without enough points: 400; a reward for someone else: 403", async () => {
    const r = await reward(bea, { cost: 100 });
    expect(await status(redeem(carla, r.id))).toBe(400);
    const theirs = await reward(bea, { cost: 5, only_for: bea.id });
    await give(carla, 10);
    expect(await status(redeem(carla, theirs.id))).toBe(403);
  });

  it("two taps at once with points for one: only one goes through", async () => {
    const solo = await person("solo");
    const group = await newGroup([
      [solo, "admin"],
      [ana, "member"],
    ]);
    const r = await solo.pb.collection("rewards").create({ group, title: "Helado", cost: 10, color: "pink", created_by: solo.id, repeatable: true });
    await give(solo, 10, group);
    const results = await Promise.all([status(redeem(solo, r.id)), status(redeem(solo, r.id)), status(redeem(solo, r.id))]);
    expect(results.filter((s) => s === 200)).toHaveLength(1);
    expect(await balance(solo, group)).toBe(0);
  });

  it("a one-time reward is archived when redeemed and back when cancelled, with the points", async () => {
    const r = await reward(bea, { cost: 15, repeatable: false, title: "Masaje" });
    await give(carla, 15);
    const before = await balance(carla);
    const { redemption, balance: left } = await redeem(carla, r.id);
    expect(left).toBe(before - 15);
    expect((await service.collection("rewards").getOne(r.id)).archived).toBe(true);
    expect(await status(redeem(carla, r.id))).toBe(409);

    // The rest of the group is told; whoever redeemed it isn't.
    const told = await ana.pb.collection("notifications").getFullList({ filter: `type = "reward_redeemed"` });
    expect(told.some((n) => (n.payload as { redemptionId: string }).redemptionId === redemption)).toBe(true);
    const self = await carla.pb.collection("notifications").getFullList({ filter: `type = "reward_redeemed"` });
    expect(self.some((n) => (n.payload as { redemptionId: string }).redemptionId === redemption)).toBe(false);

    // Only whoever redeemed it cancels it.
    expect(await status(cancel(bea, redemption))).toBe(403);
    expect((await cancel(carla, redemption)).balance).toBe(before);
    expect((await service.collection("rewards").getOne(r.id)).archived).toBe(false);
    expect((await service.collection("reward_redemptions").getOne(redemption)).status).toBe("cancelled");
    expect(await status(cancel(carla, redemption))).toBe(409);
  });

  it("delivering: not whoever redeemed it; someone else, once; they're told", async () => {
    const r = await reward(ana, { cost: 5 });
    await give(bea, 5);
    const { redemption } = await redeem(bea, r.id);
    expect(await status(deliver(bea, redemption))).toBe(403);
    expect(await status(deliver(dani, redemption))).toBe(404);
    await deliver(carla, redemption);
    expect(await service.collection("reward_redemptions").getOne(redemption)).toMatchObject({
      status: "delivered",
      delivered_by: carla.id,
    });
    expect(await status(deliver(ana, redemption))).toBe(409);
    expect(await status(cancel(bea, redemption))).toBe(409);
    const told = await bea.pb.collection("notifications").getFullList({ filter: `type = "reward_delivered"` });
    expect(told.find((n) => (n.payload as { redemptionId: string }).redemptionId === redemption)?.payload).toMatchObject({
      by: "Carla",
    });
  });

  it("the group's members see its redemptions; outsiders don't", async () => {
    const r = await reward(ana, { cost: 5 });
    await give(bea, 5);
    const { redemption } = await redeem(bea, r.id);
    expect((await carla.pb.collection("reward_redemptions").getOne(redemption)).title).toBe("Cine");
    expect(await status(dani.pb.collection("reward_redemptions").getOne(redemption))).toBe(404);
  });
});

describe("confirming points first", () => {
  const confirm = (p: Person, taskId: string) => p.pb.send(`/api/wedo/tasks/${taskId}/confirm`, { method: "POST" });

  it("only an admin switches it", async () => {
    expect(await status(bea.pb.collection("groups").update(g, { confirm_points: true }))).toBe(403);
  });

  it("while on: completing gives nothing and asks the rest; someone else confirms once", async () => {
    await ana.pb.collection("groups").update(g, { confirm_points: true });
    try {
      const start = await balance(bea);
      const t = await task(bea, 3);
      await done(bea, t.id);
      expect(await balance(bea)).toBe(start);

      // Everyone but Bea is asked.
      const asked = await service
        .collection("notifications")
        .getFullList({ filter: `task = "${t.id}" && type = "points_to_confirm"` });
      expect(asked.map((n) => n.user).sort()).toEqual([ana.id, carla.id].sort());
      expect(asked[0]!.payload).toMatchObject({ points: 3, assignee: "Bea" });

      // Not Bea herself, nor an outsider.
      expect(await status(confirm(bea, t.id))).toBe(403);
      expect(await status(confirm(dani, t.id))).toBe(404);

      await confirm(carla, t.id);
      expect(await balance(bea)).toBe(start + 3);
      expect(await status(confirm(ana, t.id))).toBe(409);
      expect(await balance(bea)).toBe(start + 3);
      // Nobody else sees «Confirmar» any more.
      const after = await service
        .collection("notifications")
        .getFullList({ filter: `task = "${t.id}" && type = "points_to_confirm"` });
      expect(after.every((n) => n.responded_at !== "")).toBe(true);

      // Undoing takes exactly those back; a pending task can't be confirmed.
      await done(bea, t.id, false);
      expect(await balance(bea)).toBe(start);
      expect(await status(confirm(carla, t.id))).toBe(409);

      // Completed again: asked again, and it can be confirmed again.
      await done(bea, t.id);
      const again = await service
        .collection("notifications")
        .getFullList({ filter: `task = "${t.id}" && type = "points_to_confirm" && responded_at = ""` });
      expect(again).toHaveLength(2);
      await confirm(ana, t.id);
      expect(await balance(bea)).toBe(start + 3);
    } finally {
      await ana.pb.collection("groups").update(g, { confirm_points: false });
    }
  });

  it("while off, there's nothing to confirm", async () => {
    const t = await task(bea, 1);
    await done(bea, t.id);
    expect(await status(confirm(carla, t.id))).toBe(409);
  });
});

describe("with the rest of the app", () => {
  it("someone already signed in who takes a participant keeps that participant's points", async () => {
    const password = randomBytes(18).toString("base64url");
    const placeholder = await service
      .collection("users")
      .create({ email: `free-${run}@rewards.test`, password, passwordConfirm: password });
    users.push(placeholder.id);
    const free = await service
      .collection("group_members")
      .create({ group: g, user: placeholder.id, role: "member", display_name: "Libre" });
    await service.collection("point_events").create({ group: g, user: placeholder.id, delta: 8, reason: "adjust" });
    const r = await reward(ana, { only_for: placeholder.id });

    await service.send("/api/wedo/claim", { method: "POST", body: { member: free.id, into: dani.id } });
    expect(await balance(dani)).toBe(8);
    expect((await service.collection("rewards").getOne(r.id)).only_for).toBe(dani.id);
  });

  it("deleting a group takes its rewards, points and redemptions", async () => {
    const solo = await person("bye");
    const group = await newGroup([[solo, "admin"]]);
    const r = await solo.pb.collection("rewards").create({ group, title: "Pizza", cost: 5, color: "teal", created_by: solo.id });
    await give(solo, 5, group);
    await redeem(solo, r.id);
    await service.collection("groups").delete(group);
    for (const c of ["rewards", "point_events", "reward_redemptions"]) {
      expect(await service.collection(c).getFullList({ filter: `group = "${group}"` }), c).toEqual([]);
    }
  });
});
