/// <reference path="../pb_data/types.d.ts" />

/**
 * Rewards and points (docs/premios.md):
 * - tasks.points (1, 3 or 5), groups.confirm_points, notification_prefs.on_rewards;
 * - rewards: each group's catalogue (anyone proposes; price and deleting,
 *   only its author or an admin: checked in pb_hooks);
 * - point_events: the ledger of points; the balance is the sum of a person's
 *   events in a group. Each person sees only their own (no ranking), and
 *   nobody writes it through the API: only hooks and routes;
 * - reward_redemptions: what was redeemed, written only by the routes.
 * Keep the colors in sync with CATEGORY_COLORS (src/lib/colors.ts).
 */
const COLORS = ["teal", "amber", "slate", "pink", "indigo", "lime", "orange", "cyan", "green", "sand", "brown", "olive"];
const NEW_TYPES = ["reward_redeemed", "reward_delivered", "reward_price_changed", "points_to_confirm"];

migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    const groups = app.findCollectionByNameOrId("groups");
    const tasks = app.findCollectionByNameOrId("tasks");

    const member = (path) =>
      `@request.auth.id != "" && ${path ? `${path}.` : ""}group_members_via_group.user ?= @request.auth.id`;
    const unchanged = (...fields) => fields.map((f) => `@request.body.${f}:isset = false`).join(" && ");
    const relation = (name, collectionId, extra = {}) => ({
      name,
      type: "relation",
      collectionId,
      maxSelect: 1,
      cascadeDelete: false,
      ...extra,
    });
    const created = { name: "created", type: "autodate", onCreate: true, onUpdate: false };
    const updated = { name: "updated", type: "autodate", onCreate: true, onUpdate: true };

    // 0 means «not set» (PocketBase numbers can't be null): the tasks hook turns it into 1.
    tasks.fields.add(new NumberField({ name: "points", onlyInt: true, min: 0, max: 5 }));
    app.save(tasks);
    app.db().newQuery("UPDATE tasks SET points = 1 WHERE points IS NULL OR points = 0").execute();

    // Only admins switch it (pb_hooks).
    groups.fields.add(new BoolField({ name: "confirm_points" }));
    app.save(groups);

    const prefs = app.findCollectionByNameOrId("notification_prefs");
    prefs.fields.add(new BoolField({ name: "on_rewards" }));
    app.save(prefs);
    app.db().newQuery("UPDATE notification_prefs SET on_rewards = TRUE").execute();

    const notifications = app.findCollectionByNameOrId("notifications");
    const type = notifications.fields.getByName("type");
    type.values = [...type.values, ...NEW_TYPES];
    app.save(notifications);

    const rewards = new Collection({
      type: "base",
      name: "rewards",
      fields: [
        relation("group", groups.id, { required: true, cascadeDelete: true }),
        { name: "title", type: "text", required: true, min: 1, max: 60 },
        // 5–100, multiple of 5 (the multiple is checked in pb_hooks).
        { name: "cost", type: "number", required: true, onlyInt: true, min: 5, max: 100 },
        // Empty: for everyone.
        relation("only_for", users.id),
        { name: "repeatable", type: "bool" },
        { name: "color", type: "select", required: true, maxSelect: 1, values: COLORS },
        relation("created_by", users.id),
        { name: "archived", type: "bool" },
        created,
        updated,
      ],
      indexes: ['CREATE INDEX idx_rewards_group ON rewards ("group")'],
      listRule: member("group"),
      viewRule: member("group"),
      createRule: `${member("group")} && created_by = @request.auth.id && ${unchanged("archived")}`,
      updateRule: `${member("group")} && ${unchanged("group", "created_by", "archived")}`,
      deleteRule: member("group"),
    });
    app.save(rewards);

    const redemptions = new Collection({
      type: "base",
      name: "reward_redemptions",
      fields: [
        relation("group", groups.id, { required: true, cascadeDelete: true }),
        // Emptied if the reward is deleted: title and cost are copied.
        relation("reward", rewards.id),
        relation("user", users.id, { required: true, cascadeDelete: true }),
        { name: "title", type: "text", required: true, min: 1, max: 60 },
        { name: "cost", type: "number", required: true, onlyInt: true, min: 0, max: 100 },
        { name: "status", type: "select", required: true, maxSelect: 1, values: ["pending", "delivered", "cancelled"] },
        relation("delivered_by", users.id),
        { name: "delivered_at", type: "date" },
        created,
      ],
      indexes: ['CREATE INDEX idx_redemptions_group ON reward_redemptions ("group", status)'],
      listRule: member("group"),
      viewRule: member("group"),
      // Only the routes in pb_hooks.
      createRule: null,
      updateRule: null,
      deleteRule: null,
    });
    app.save(redemptions);

    const events = new Collection({
      type: "base",
      name: "point_events",
      fields: [
        relation("group", groups.id, { required: true, cascadeDelete: true }),
        relation("user", users.id, { required: true, cascadeDelete: true }),
        { name: "delta", type: "number", required: true, onlyInt: true, min: -100, max: 100 },
        {
          name: "reason",
          type: "select",
          required: true,
          maxSelect: 1,
          values: ["task_done", "task_undone", "redeem", "redeem_cancel", "adjust"],
        },
        // Emptied when the task is deleted: the points stay.
        relation("task", tasks.id),
        relation("redemption", redemptions.id),
        created,
      ],
      indexes: [
        'CREATE INDEX idx_point_events_balance ON point_events ("group", user)',
        "CREATE INDEX idx_point_events_task ON point_events (task)",
      ],
      // Each person sees only their own points: no ranking, not even through the API.
      listRule: "user = @request.auth.id",
      viewRule: "user = @request.auth.id",
      createRule: null,
      updateRule: null,
      deleteRule: null,
    });
    app.save(events);
  },
  (app) => {
    for (const name of ["point_events", "reward_redemptions", "rewards"]) {
      app.delete(app.findCollectionByNameOrId(name));
    }
    const notifications = app.findCollectionByNameOrId("notifications");
    app
      .db()
      .newQuery(
        "DELETE FROM notifications WHERE type IN ('reward_redeemed', 'reward_delivered', 'reward_price_changed', 'points_to_confirm')",
      )
      .execute();
    const type = notifications.fields.getByName("type");
    type.values = type.values.filter((v) => !NEW_TYPES.includes(v));
    app.save(notifications);

    for (const [name, field] of [
      ["notification_prefs", "on_rewards"],
      ["groups", "confirm_points"],
      ["tasks", "points"],
    ]) {
      const c = app.findCollectionByNameOrId(name);
      c.fields.removeByName(field);
      app.save(c);
    }
  },
);
