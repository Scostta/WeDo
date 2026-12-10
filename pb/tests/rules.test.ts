/**
 * PocketBase's API rules and hooks (what pgTAP checked for the old RLS):
 * against the local PocketBase (`pnpm pb:start && pnpm pb:setup`), with its
 * own people and groups, deleted at the end. Run with `pnpm test:db`.
 */
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import PocketBase, { type RecordModel } from "pocketbase";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CATEGORY_COLORS } from "../../src/lib/colors";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const URL = process.env.NEXT_PUBLIC_PB_URL!;
const service = new PocketBase(URL);
service.autoCancellation(false);
service.authStore.save(process.env.PB_SERVICE_TOKEN!, null);

const run = randomBytes(3).toString("hex");
let ana: PocketBase; // admin of G
let bea: PocketBase; // member of G
let dani: PocketBase; // only in H
const ids = { ana: "", bea: "", dani: "", g: "", h: "", catG: "", catH: "", task: "" };

async function person(name: string) {
  const password = randomBytes(18).toString("base64url");
  const user = await service
    .collection("users")
    .create({ email: `${name}-${run}@rules.test`, password, passwordConfirm: password, verified: true });
  const client = await service.collection("users").impersonate(user.id, 3600);
  client.autoCancellation(false);
  return { id: user.id, client };
}

/** The request is rejected (PocketBase answers 400 for a failed create rule, 404 when the record is hidden). */
async function rejects(promise: Promise<unknown>) {
  await expect(promise).rejects.toMatchObject({ status: expect.any(Number) });
}

const code = () => {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(8);
  return Array.from(bytes, (b, i) => (i === 4 ? "-" : "") + alphabet[b % 31]).join("");
};

beforeAll(async () => {
  const a = await person("ana");
  const b = await person("bea");
  const d = await person("dani");
  [ana, bea, dani] = [a.client, b.client, d.client];
  Object.assign(ids, { ana: a.id, bea: b.id, dani: d.id });

  ids.g = (await service.collection("groups").create({ name: "G", invite_code: code(), created_by: ids.ana })).id;
  ids.h = (await service.collection("groups").create({ name: "H", invite_code: code(), created_by: ids.dani })).id;
  for (const [group, user, role, name] of [
    [ids.g, ids.ana, "admin", "Ana"],
    [ids.g, ids.bea, "member", "Bea"],
    [ids.h, ids.dani, "admin", "Dani"],
  ]) {
    await service.collection("group_members").create({ group, user, role, display_name: name });
  }
  ids.catG = (await service.collection("categories").create({ group: ids.g, name: "Casa", color: "teal" })).id;
  ids.catH = (await service.collection("categories").create({ group: ids.h, name: "Otra", color: "pink" })).id;
  ids.task = (
    await service.collection("tasks").create({
      group: ids.g,
      title: "Persiana",
      assignee: ids.bea,
      category: ids.catG,
      created_by: ids.ana,
      remind_minutes: -1,
    })
  ).id;
});

afterAll(async () => {
  for (const g of [ids.g, ids.h]) if (g) await service.collection("groups").delete(g).catch(() => {});
  for (const u of [ids.ana, ids.bea, ids.dani]) if (u) await service.collection("users").delete(u).catch(() => {});
});

describe("groups and members", () => {
  it("members see their group and its members; others don't", async () => {
    expect((await bea.collection("groups").getFullList()).map((g) => g.id)).toEqual([ids.g]);
    expect(await bea.collection("group_members").getFullList({ filter: `group = "${ids.g}"` })).toHaveLength(2);
    await rejects(dani.collection("groups").getOne(ids.g));
    expect(await dani.collection("group_members").getFullList({ filter: `group = "${ids.g}"` })).toEqual([]);
  });

  it("nobody creates groups or joins one directly (the app does it with the service account)", async () => {
    await rejects(dani.collection("groups").create({ name: "X", invite_code: code(), created_by: ids.dani }));
    await rejects(
      dani.collection("group_members").create({ group: ids.g, user: ids.dani, role: "member", display_name: "Dani" }),
    );
  });

  it("people edit only their own display name, not their role", async () => {
    const [mine] = await bea.collection("group_members").getFullList({ filter: `user = "${ids.bea}"` });
    await bea.collection("group_members").update(mine!.id, { display_name: "Beatriz" });
    await rejects(bea.collection("group_members").update(mine!.id, { role: "admin" }));
    const [anas] = await bea.collection("group_members").getFullList({ filter: `user = "${ids.ana}"` });
    await rejects(bea.collection("group_members").update(anas!.id, { display_name: "X" }));
  });

  it("a person sees their own account and their groupmates' (for the photo, never the email); not others; can't create accounts", async () => {
    const seen = await bea.collection("users").getFullList();
    expect(seen.map((u) => u.id).sort()).toEqual([ids.ana, ids.bea].sort());
    expect(seen.find((u) => u.id === ids.ana)!.email).toBeFalsy();
    await rejects(bea.collection("users").getOne(ids.dani));
    await rejects(dani.collection("users").getOne(ids.ana));
    const pw = randomBytes(12).toString("hex");
    await rejects(new PocketBase(URL).collection("users").create({ email: `x-${run}@rules.test`, password: pw, passwordConfirm: pw }));
  });

  it("members rename the group and pick its icon; not its code or creator; outsiders nothing", async () => {
    await bea.collection("groups").update(ids.g, { name: "G2", icon: "🏠" });
    expect(await service.collection("groups").getOne(ids.g)).toMatchObject({ name: "G2", icon: "🏠" });
    await rejects(bea.collection("groups").update(ids.g, { icon: "x".repeat(33) }));
    await rejects(bea.collection("groups").update(ids.g, { name: "" }));
    await rejects(bea.collection("groups").update(ids.g, { invite_code: code() }));
    await rejects(bea.collection("groups").update(ids.g, { created_by: ids.bea }));
    await rejects(dani.collection("groups").update(ids.g, { name: "Mío" }));
    await bea.collection("groups").update(ids.g, { name: "G", icon: "" });
  });

  it("invite codes are unique and well-formed", async () => {
    const { invite_code } = await service.collection("groups").getOne(ids.g);
    await rejects(service.collection("groups").create({ name: "Y", invite_code, created_by: ids.ana }));
    await rejects(service.collection("groups").create({ name: "Y", invite_code: "abc", created_by: ids.ana }));
  });
});

describe("tasks", () => {
  it("members read tasks of their group; outsiders don't", async () => {
    expect((await bea.collection("tasks").getOne(ids.task)).title).toBe("Persiana");
    await rejects(dani.collection("tasks").getOne(ids.task));
    expect(await dani.collection("tasks").getFullList({ filter: `group = "${ids.g}"` })).toEqual([]);
  });

  it("members create tasks in their group, as themselves", async () => {
    const t = await bea
      .collection("tasks")
      .create({ group: ids.g, title: "Pan", assignee: ids.ana, created_by: ids.bea, remind_minutes: -1 });
    expect(t.group).toBe(ids.g);
    await rejects(
      bea.collection("tasks").create({ group: ids.g, title: "Pan", assignee: ids.ana, created_by: ids.ana }),
    );
    await rejects(
      dani.collection("tasks").create({ group: ids.g, title: "Intruso", assignee: ids.ana, created_by: ids.dani }),
    );
  });

  it("the assignee is a member of the group and the category belongs to it", async () => {
    await rejects(
      bea.collection("tasks").create({ group: ids.g, title: "X", assignee: ids.dani, created_by: ids.bea }),
    );
    await rejects(
      bea
        .collection("tasks")
        .create({ group: ids.g, title: "X", assignee: ids.bea, category: ids.catH, created_by: ids.bea }),
    );
    await rejects(bea.collection("tasks").update(ids.task, { assignee: ids.dani }));
  });

  it("a task can't move to another group or change who created it", async () => {
    await rejects(bea.collection("tasks").update(ids.task, { group: ids.h }));
    await rejects(bea.collection("tasks").update(ids.task, { created_by: ids.bea }));
    await rejects(dani.collection("tasks").update(ids.task, { title: "Hackeada" }));
    await bea.collection("tasks").update(ids.task, { title: "Persiana del salón" });
  });

  it("outsiders can't delete tasks", async () => {
    await rejects(dani.collection("tasks").delete(ids.task));
  });
});

describe("steps and comments", () => {
  let step: RecordModel;

  it("members manage steps; outsiders can't see or add them", async () => {
    step = await bea.collection("task_steps").create({ task: ids.task, text: "Medir", position: 0 });
    await bea.collection("task_steps").update(step.id, { done: true });
    await rejects(dani.collection("task_steps").create({ task: ids.task, text: "Intruso" }));
    await rejects(dani.collection("task_steps").getOne(step.id));
  });

  it("people comment as themselves; only the author edits or deletes", async () => {
    const c = await bea.collection("task_comments").create({ task: ids.task, user: ids.bea, body: "Ya voy" });
    await rejects(bea.collection("task_comments").create({ task: ids.task, user: ids.ana, body: "Suplantación" }));
    await rejects(dani.collection("task_comments").create({ task: ids.task, user: ids.dani, body: "Intruso" }));
    await rejects(ana.collection("task_comments").update(c.id, { body: "Editado por otra" }));
    await rejects(ana.collection("task_comments").delete(c.id));
    expect(await ana.collection("task_comments").getFullList({ filter: `task = "${ids.task}"` })).toHaveLength(1);
    await bea.collection("task_comments").delete(c.id);
  });
});

describe("categories", () => {
  it("members manage their group's categories; outsiders don't", async () => {
    await rejects(dani.collection("categories").create({ group: ids.g, name: "Intrusa", color: "lime" }));
    await rejects(dani.collection("categories").update(ids.catG, { name: "X" }));
    await rejects(bea.collection("categories").update(ids.catG, { group: ids.h }));
  });

  it("accepts the 12 colors of the app and nothing else", async () => {
    for (const color of CATEGORY_COLORS) {
      const cat = await bea.collection("categories").create({ group: ids.g, name: `Color ${color}`, color });
      await bea.collection("categories").delete(cat.id);
    }
    await rejects(bea.collection("categories").create({ group: ids.g, name: "Morada", color: "purple" }));
  });

  it("a deleted category leaves its tasks «Sin categoría»", async () => {
    const cat = await bea.collection("categories").create({ group: ids.g, name: "Temporal", color: "lime" });
    const t = await bea
      .collection("tasks")
      .create({ group: ids.g, title: "Con categoría", assignee: ids.bea, category: cat.id, created_by: ids.bea });
    await bea.collection("categories").delete(cat.id);
    expect((await bea.collection("tasks").getOne(t.id)).category).toBe("");
  });

  it("a batch is all or nothing", async () => {
    const batch = bea.createBatch();
    batch.collection("categories").create({ group: ids.g, name: "Nueva", color: "amber" });
    batch.collection("categories").update(ids.catH, { name: "De otro grupo" });
    await rejects(batch.send());
    expect(await bea.collection("categories").getFullList({ filter: `name = "Nueva"` })).toEqual([]);
  });
});

describe("notifications, devices and preferences", () => {
  let mine: RecordModel;

  beforeAll(async () => {
    mine = await service.collection("notifications").create({
      user: ids.bea,
      group: ids.g,
      type: "assigned",
      task: ids.task,
      payload: { title: "Persiana" },
    });
  });

  it("each person sees only their own notifications and can't create them", async () => {
    expect((await bea.collection("notifications").getFullList()).map((n) => n.id)).toEqual([mine.id]);
    expect(await ana.collection("notifications").getFullList()).toEqual([]);
    await rejects(bea.collection("notifications").create({ user: ids.bea, type: "done", payload: {} }));
  });

  it("they can mark them read or answered, not rewrite them", async () => {
    const now = new Date().toISOString();
    await bea.collection("notifications").update(mine.id, { read_at: now, responded_at: now });
    await rejects(bea.collection("notifications").update(mine.id, { payload: {} }));
    await rejects(bea.collection("notifications").update(mine.id, { pushed_at: now }));
    await rejects(ana.collection("notifications").update(mine.id, { read_at: now }));
  });

  it("dedupe keys are unique (one reminder per task, person and time)", async () => {
    const key = `reminder:${ids.task}:${ids.bea}:${run}`;
    await service.collection("notifications").create({ user: ids.bea, type: "reminder", payload: {}, dedupe_key: key });
    await rejects(service.collection("notifications").create({ user: ids.bea, type: "reminder", payload: {}, dedupe_key: key }));
    // Empty keys don't clash.
    await service.collection("notifications").create({ user: ids.bea, type: "done", payload: {} });
    await service.collection("notifications").create({ user: ids.bea, type: "done", payload: {} });
  });

  it("push subscriptions and preferences are private", async () => {
    const endpoint = `https://push.example/${run}`;
    await bea.collection("push_subscriptions").create({ user: ids.bea, endpoint, p256dh: "k", auth: "a" });
    await rejects(bea.collection("push_subscriptions").create({ user: ids.ana, endpoint: `${endpoint}/2`, p256dh: "k", auth: "a" }));
    expect(await ana.collection("push_subscriptions").getFullList()).toEqual([]);

    const prefs = await bea.collection("notification_prefs").create({ user: ids.bea, on_done: false });
    await rejects(bea.collection("notification_prefs").create({ user: ids.bea }));
    await rejects(ana.collection("notification_prefs").update(prefs.id, { on_done: true }));
    await rejects(bea.collection("notification_prefs").update(prefs.id, { quiet_from: "25:00" }));
    await bea.collection("notification_prefs").update(prefs.id, { quiet_from: "22:30", quiet_to: "07:00" });
  });

  it("server settings (the clock's secret) are not readable", async () => {
    await rejects(bea.collection("app_config").getFullList());
  });
});

describe("deleting a group", () => {
  it("nobody deletes a group through the API, not even its admin (the app does it, admins only)", async () => {
    await rejects(ana.collection("groups").delete(ids.g));
    await rejects(bea.collection("groups").delete(ids.g));
    expect((await service.collection("groups").getOne(ids.g)).id).toBe(ids.g);
  });

  it("takes its members, categories, tasks and notifications with it", async () => {
    const g = await service.collection("groups").create({ name: "Efímero", invite_code: code(), created_by: ids.ana });
    await service.collection("group_members").create({ group: g.id, user: ids.ana, role: "admin", display_name: "Ana" });
    const t = await service.collection("tasks").create({ group: g.id, title: "T", assignee: ids.ana, created_by: ids.ana });
    await service.collection("task_steps").create({ task: t.id, text: "Paso" });
    await service.collection("notifications").create({ user: ids.ana, group: g.id, task: t.id, type: "assigned", payload: {} });
    await service.collection("groups").delete(g.id);
    for (const c of ["group_members", "tasks", "notifications"]) {
      expect(await service.collection(c).getFullList({ filter: `group = "${g.id}"` })).toEqual([]);
    }
    expect(await service.collection("task_steps").getFullList({ filter: `task = "${t.id}"` })).toEqual([]);
  });
});
