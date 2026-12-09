import PocketBase from "pocketbase";
import { E2E, seedContent, seedGroup, seedRewards } from "../pb/seed.mjs";
import { e2eNow } from "./test";

/**
 * The e2e tests have their own copy of the seed: same group, people and
 * categories («Casa», Patricia, Marcos…) but other ids, emails @e2e.test and
 * invite code TEST-E2E2. Before every run, everything @e2e.test is deleted
 * and the copy is created again. The «Casa» you use by hand (@wedo.test) is
 * never touched. People created through the app during the tests get
 * @invitado.e2e.test (WEDO_GUEST_DOMAIN in playwright.config.ts).
 */
export default async function globalSetup() {
  const pb = new PocketBase(process.env.NEXT_PUBLIC_PB_URL);
  pb.autoCancellation(false);
  pb.authStore.save(process.env.PB_SERVICE_TOKEN ?? "", null);

  // Groups created by test people (their members, tasks… go with them), then the people.
  const people = pb.filter("email ~ {:domain}", { domain: `%${E2E.domain}` });
  const groups = await pb.collection("groups").getFullList({ filter: `created_by.email ~ "%${E2E.domain}"`, fields: "id" });
  for (const g of groups) await pb.collection("groups").delete(g.id);
  const users = await pb.collection("users").getFullList({ filter: people, fields: "id" });
  for (const u of users) await pb.collection("users").delete(u.id);

  // OAuth clients registered by e2e/oauth-client.ts (their codes and tokens went with the people).
  const clients = await pb
    .collection("oauth_clients")
    .getFullList({ filter: 'client_name = "Cliente de prueba" || client_name = "App de Ajustes"', fields: "id" });
  for (const c of clients) await pb.collection("oauth_clients").delete(c.id);

  await seedGroup(pb, E2E);
  // Dated around the e2e clock's «now» (12:00 in Madrid today), like the app sees it.
  await seedContent(pb, E2E, e2eNow());
  await seedRewards(pb, E2E);
}
