import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { serviceClient } from "./helpers";
import { connect } from "./oauth-client";
import { expect, test } from "./test";

// The MCP endpoint as Claude uses it: OAuth token from the consent page, then
// the official MCP client. Patricia (this project's session) is the person.

async function mcpClient(baseURL: string, access: string) {
  const client = new Client({ name: "e2e", version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL("/api/mcp", baseURL), {
      requestInit: { headers: { Authorization: `Bearer ${access}` } },
    }),
  );
  return client;
}

async function call(client: Client, name: string, args: Record<string, unknown> = {}) {
  const result = (await client.callTool({ name, arguments: args })) as CallToolResult;
  const text = result.content[0]?.type === "text" ? result.content[0].text : "";
  return { isError: Boolean(result.isError), text, data: result.isError ? null : JSON.parse(text) };
}

test("without a token: 401 that says where to connect", async ({ request }) => {
  const res = await request.post("/api/mcp", { data: { jsonrpc: "2.0", id: 1, method: "tools/list" } });
  expect(res.status()).toBe(401);
  expect(res.headers()["www-authenticate"]).toMatch(/^Bearer resource_metadata="http.+\/\.well-known\/oauth-protected-resource\/api\/mcp"$/);
  const bad = await request.post("/api/mcp", {
    data: { jsonrpc: "2.0", id: 1, method: "tools/list" },
    headers: { Authorization: "Bearer wdat_nope" },
  });
  expect(bad.status()).toBe(401);
  expect(bad.headers()["www-authenticate"]).toContain('error="invalid_token"');
});

test("Claude reads, creates, completes, reopens and comments as Patricia", async ({ page, request, baseURL }) => {
  const { access } = await connect(page, request);
  const client = await mcpClient(baseURL!, access);
  const service = serviceClient();
  const marcos = await service.collection("users").getFirstListItem('email = "marcos@e2e.test"', { fields: "id" });
  let taskId = "";

  try {
    // The tools, with the read-only ones marked.
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "add_comment",
      "complete_task",
      "create_task",
      "get_task",
      "list_groups",
      "list_tasks",
      "my_rewards",
      "reopen_task",
      "update_task",
      "weekly_summary",
    ]);
    expect(tools.find((t) => t.name === "list_tasks")?.annotations?.readOnlyHint).toBe(true);
    expect(tools.find((t) => t.name === "create_task")?.annotations?.readOnlyHint).toBe(false);

    // Reading: her groups and the group's tasks.
    const groups = await call(client, "list_groups");
    const casa = groups.data.find((g: { name: string }) => g.name === "Casa");
    expect(casa).toMatchObject({ me: "Patricia", my_role: "admin" });
    expect(casa.members.map((m: { name: string }) => m.name)).toEqual(expect.arrayContaining(["Marcos", "Lucía", "Andrés"]));
    const tasks = await call(client, "list_tasks", { group: "casa" });
    expect(tasks.data.group).toBe("Casa");
    expect(tasks.data.count).toBeGreaterThan(0);
    const unknown = await call(client, "list_tasks", { group: "casa", assignee: "Ramón" });
    expect(unknown.isError).toBe(true);
    expect(unknown.text).toContain("No people called «Ramón»");

    // Creating from a phrase, with the quick-add parser.
    const created = await call(client, "create_task", { group: "Casa", text: "Marcos sacar la basura del MCP mañana a las 21h, 3 puntos" });
    expect(created.data.created).toMatchObject({
      title: expect.stringMatching(/^Sacar la basura del MCP$/i),
      assignee: "Marcos",
      due: "Mañana 21:00",
      points: 3,
      done: false,
    });
    taskId = created.data.created.id;
    const assigned = await service.collection("notifications").getFullList({
      filter: service.filter("task = {:t} && user = {:u} && type = 'assigned'", { t: taskId, u: marcos.id }),
    });
    expect(assigned).toHaveLength(1);

    // Completing: Marcos gets the points and is told.
    const done = await call(client, "complete_task", { task_id: taskId });
    expect(done.data.task.done).toBe(true);
    expect(done.data.points).toBe("+3 puntos for Marcos.");
    const earned = await service.collection("point_events").getFullList({
      filter: service.filter("task = {:t} && user = {:u}", { t: taskId, u: marcos.id }),
    });
    expect(earned.reduce((sum, e) => sum + (e.delta as number), 0)).toBe(3);
    const told = await service.collection("notifications").getFullList({
      filter: service.filter("task = {:t} && user = {:u} && type = 'done'", { t: taskId, u: marcos.id }),
    });
    expect(told).toHaveLength(1);

    // Reopening takes them back; a comment shows in the task.
    expect((await call(client, "reopen_task", { task_id: taskId })).data.task.done).toBe(false);
    const after = await service.collection("point_events").getFullList({ filter: service.filter("task = {:t}", { t: taskId }) });
    expect(after.reduce((sum, e) => sum + (e.delta as number), 0)).toBe(0);
    await call(client, "add_comment", { task_id: taskId, text: "Lo dejo para mañana" });
    const detail = await call(client, "get_task", { task_id: taskId });
    expect(detail.data.comments).toEqual([expect.objectContaining({ by: "Patricia", text: "Lo dejo para mañana" })]);

    // Changing: to Lucía, 5 points.
    const updated = await call(client, "update_task", { task_id: taskId, assignee: "luc", points: 5 });
    expect(updated.data.updated).toMatchObject({ assignee: "Lucía", points: 5 });

    // Revoking the token ends it.
    expect((await request.post("/oauth/revoke", { form: { token: access } })).status()).toBe(200);
    const res = await request.post("/api/mcp", {
      data: { jsonrpc: "2.0", id: 1, method: "tools/list" },
      headers: { Authorization: `Bearer ${access}`, Accept: "application/json, text/event-stream" },
    });
    expect(res.status()).toBe(401);
  } finally {
    await client.close();
    // Leave «Casa» as it was for the other tests.
    if (taskId) {
      for (const n of await service.collection("notifications").getFullList({ filter: service.filter("task = {:t}", { t: taskId }) })) {
        await service.collection("notifications").delete(n.id);
      }
      await service.collection("tasks").delete(taskId);
    }
  }
});
