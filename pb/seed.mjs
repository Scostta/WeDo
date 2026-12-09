// The example group «Casa»: 4 people, 5 categories and tasks around today.
// Used by `pnpm pb:setup` (your local «Casa», @wedo.test) and by the e2e tests
// (their own copy: other ids, @e2e.test, code TEST-E2E2). Needs a client
// authenticated with the service (superuser) token.
import { randomBytes } from "node:crypto";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

const TZ = "Europe/Madrid";

export const CASA = { prefix: "wedo", domain: "wedo.test", code: "CASA-4KQ7" };
export const E2E = { prefix: "e2ex", domain: "e2e.test", code: "TEST-E2E2" };

/** 15-character PocketBase id: prefix (4) + kind (1) + number (10). */
export const seedId = (prefix, kind, n) => `${prefix}${kind}${String(n).padStart(10, "0")}`;

const PEOPLE = [
  ["patricia", "Patricia", "admin"],
  ["marcos", "Marcos", "member"],
  ["lucia", "Lucía", "member"],
  ["andres", "Andrés", "member"],
];

async function exists(pb, collection, id) {
  try {
    await pb.collection(collection).getOne(id, { fields: "id" });
    return true;
  } catch {
    return false;
  }
}

/** Creates the people and the group with its members (whatever already exists is left as is). */
export async function seedGroup(pb, { prefix, domain, code }) {
  const user = (i) => seedId(prefix, "u", i + 1);
  for (const [i, [name]] of PEOPLE.entries()) {
    if (await exists(pb, "users", user(i))) continue;
    const password = randomBytes(24).toString("base64url");
    await pb.collection("users").create({
      id: user(i),
      email: `${name}@${domain}`,
      password,
      passwordConfirm: password,
      verified: true,
    });
  }

  const group = seedId(prefix, "g", 1);
  const created = !(await exists(pb, "groups", group));
  if (created) {
    await pb.collection("groups").create({ id: group, name: "Casa", invite_code: code, created_by: user(0) });
  }
  for (const [i, [, displayName, role]] of PEOPLE.entries()) {
    const id = seedId(prefix, "m", i + 1);
    if (await exists(pb, "group_members", id)) continue;
    // Everyone already took their place (as if they had opened the link).
    await pb
      .collection("group_members")
      .create({ id, group, user: user(i), role, display_name: displayName, joined_at: new Date().toISOString() });
  }
  return { group, created };
}

/** Replaces the group's categories and tasks with the example ones, dated around today. */
export async function seedContent(pb, { prefix }, now = new Date()) {
  const group = seedId(prefix, "g", 1);
  const user = (n) => seedId(prefix, "u", n);
  const category = (n) => seedId(prefix, "c", n);
  const task = (n) => seedId(prefix, "t", n);

  const old = await pb.collection("tasks").getFullList({ filter: pb.filter("group = {:group}", { group }), fields: "id" });
  for (const t of old) await pb.collection("tasks").delete(t.id);
  const oldCategories = await pb
    .collection("categories")
    .getFullList({ filter: pb.filter("group = {:group}", { group }), fields: "id" });
  for (const c of oldCategories) await pb.collection("categories").delete(c.id);

  const categories = [
    ["Casa", "teal"],
    ["Compra", "amber"],
    ["Coche", "slate"],
    ["Planes", "pink"],
    ["Papeleo", "indigo"],
  ];
  for (const [i, [name, color]] of categories.entries()) {
    await pb.collection("categories").create({ id: category(i + 1), group, name, color, position: i });
  }

  // Hours from today's midnight in Madrid.
  const midnight = fromZonedTime(`${formatInTimeZone(now, TZ, "yyyy-MM-dd")}T00:00:00`, TZ).getTime();
  const at = (hours) => (hours === null ? "" : new Date(midnight + hours * 3_600_000).toISOString());

  // [title, assignee, category, due (h), all day, repeat, remind (min), done (h), position]
  const tasks = [
    ["Arreglar la persiana", 2, 1, -4, false, "", -1, null, 0],
    ["Bajar la basura y el reciclaje", 2, 1, 21, false, "daily", -1, null, 1],
    ["Llamar al fontanero", 1, 1, 35, false, "", -1, null, 2],
    ["Comprar pan y fruta", 1, 2, 18.5, false, "", 30, null, 0],
    ["Hacer la compra semanal", 3, 2, -12, false, "weekly", -1, -11, 1],
    ["Llevar el coche al taller", 4, 3, 33, false, "", 60, null, 0],
    ["Reservar cena del sábado", 3, 4, 48, true, "", -1, null, 0],
    ["Pagar el IBI", 1, 5, 154, false, "", 1440, null, 0],
    ["Renovar el DNI", 4, null, null, false, "", -1, null, 0],
    ["Regar las plantas", 3, null, 9, false, "", -1, 9.25, 1],
  ];
  for (const [i, [title, assignee, cat, due, allDay, repeat, remind, done, position]] of tasks.entries()) {
    await pb.collection("tasks").create({
      id: task(i + 1),
      group,
      title,
      assignee: user(assignee),
      category: cat ? category(cat) : "",
      due_at: at(due),
      all_day: allDay,
      repeat_rule: repeat,
      remind_minutes: remind,
      done_at: done === null ? "" : at(done),
      position,
      created_by: user(1),
    });
  }

  const steps = [
    ["Pan de barra", true],
    ["Plátanos", true],
    ["Manzanas", false],
    ["Naranjas", false],
    ["Fresas", false],
  ];
  for (const [i, [text, done]] of steps.entries()) {
    await pb.collection("task_steps").create({ task: task(4), text, done, position: i });
  }

  await pb.collection("task_comments").create({ task: task(1), user: user(1), body: "¿Llamo yo al técnico?" });
  await pb
    .collection("task_comments")
    .create({ task: task(1), user: user(2), body: "No hace falta, lo miro yo esta semana." });
}
