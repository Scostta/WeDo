/// <reference path="../pb_data/types.d.ts" />

/**
 * WeDo's schema: collections, API rules (who reads and writes what) and the
 * login by email code (OTP). Same rules as the old Postgres RLS:
 * - only the members of a group read and write its data;
 * - groups and memberships are created by the app's service account
 *   (create group, join with a code), never directly by a person;
 * - each person sees only their own notifications, devices and preferences.
 *
 * Numbers that can be «none» (remind_minutes, default_remind_minutes) use -1,
 * because PocketBase numbers can't be null. Empty dates mean null.
 */
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");

    // Nobody signs up or edits their account through the API: the app creates
    // people when they ask for their first code.
    users.listRule = "id = @request.auth.id";
    users.viewRule = "id = @request.auth.id";
    users.createRule = null;
    users.updateRule = null;
    users.deleteRule = null;

    users.otp.enabled = true;
    users.otp.length = 6;
    users.otp.duration = 900; // 15 minutes
    users.otp.emailTemplate.subject = "Tu acceso a WeDo";
    users.otp.emailTemplate.body = `<!doctype html>
<html lang="es">
  <body style="margin:0;padding:24px;background:#F7F5FB;font-family:Montserrat,Arial,sans-serif;color:#1C1836">
    <div style="max-width:420px;margin:0 auto;background:#FFFFFF;border:1px solid #E6E2EF;border-radius:16px;padding:24px">
      <h1 style="margin:0 0 8px;font-size:20px;color:#172B80">Entra en WeDo</h1>
      <p style="margin:0 0 20px;font-size:15px;line-height:1.5">Pulsa el botón para entrar:</p>
      <p style="margin:0 0 24px">
        <a href="{APP_URL}/auth/confirm?otp={OTP_ID}&code={OTP}"
           style="display:inline-block;background:#7435DC;color:#FFFFFF;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:12px">Entrar en WeDo</a>
      </p>
      <p style="margin:0 0 8px;font-size:15px;line-height:1.5">¿Usas la app instalada en el móvil? Escribe este código en la app:</p>
      <p style="margin:0 0 20px;font-size:28px;font-weight:700;letter-spacing:6px">{OTP}</p>
      <p style="margin:0;font-size:13px;color:#5E5A70">Si no has pedido entrar, ignora este correo.</p>
    </div>
  </body>
</html>`;
    // No «new sign-in from another device» emails: people sign in with a code every time.
    users.authAlert.enabled = false;
    // 30 days; the app renews the token while it's being used.
    users.authToken.duration = 30 * 24 * 60 * 60;
    app.save(users);

    const member = (path) =>
      `@request.auth.id != "" && ${path ? `${path}.` : ""}group_members_via_group.user ?= @request.auth.id`;
    const unchanged = (...fields) => fields.map((f) => `@request.body.${f}:isset = false`).join(" && ");
    const text = (name, min, max, extra = {}) => ({ name, type: "text", required: min > 0, min, max, ...extra });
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

    const groups = new Collection({
      type: "base",
      name: "groups",
      fields: [
        text("name", 1, 60),
        text("invite_code", 9, 9, { pattern: "^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$" }),
        relation("created_by", users.id),
        created,
        updated,
      ],
      indexes: ["CREATE UNIQUE INDEX idx_groups_invite_code ON groups (invite_code)"],
    });
    app.save(groups);

    const members = new Collection({
      type: "base",
      name: "group_members",
      fields: [
        relation("group", groups.id, { required: true, cascadeDelete: true }),
        relation("user", users.id, { required: true, cascadeDelete: true }),
        { name: "role", type: "select", required: true, maxSelect: 1, values: ["admin", "member"] },
        text("display_name", 1, 40),
        created,
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_members_group_user ON group_members ("group", "user")',
        'CREATE INDEX idx_members_user ON group_members ("user")',
      ],
      listRule: member("group"),
      viewRule: member("group"),
      createRule: null,
      updateRule: `user = @request.auth.id && ${unchanged("group", "user", "role")}`,
      deleteRule: null,
    });
    app.save(members);

    // Now that the back relation exists.
    groups.listRule = member("");
    groups.viewRule = member("");
    app.save(groups);

    const categories = new Collection({
      type: "base",
      name: "categories",
      fields: [
        relation("group", groups.id, { required: true, cascadeDelete: true }),
        text("name", 1, 40),
        {
          name: "color",
          type: "select",
          required: true,
          maxSelect: 1,
          values: ["teal", "amber", "slate", "pink", "indigo", "lime"],
        },
        { name: "position", type: "number", onlyInt: true },
        created,
      ],
      indexes: ['CREATE INDEX idx_categories_group ON categories ("group")'],
      listRule: member("group"),
      viewRule: member("group"),
      createRule: member("group"),
      updateRule: `${member("group")} && ${unchanged("group")}`,
      deleteRule: member("group"),
    });
    app.save(categories);

    const tasks = new Collection({
      type: "base",
      name: "tasks",
      fields: [
        relation("group", groups.id, { required: true, cascadeDelete: true }),
        text("title", 1, 200),
        relation("assignee", users.id, { required: true }),
        relation("category", categories.id),
        { name: "due_at", type: "date" },
        { name: "all_day", type: "bool" },
        { name: "repeat_rule", type: "select", maxSelect: 1, values: ["daily", "weekly", "monthly"] },
        // -1: no reminder.
        { name: "remind_minutes", type: "number", onlyInt: true, min: -1, max: 10080 },
        { name: "done_at", type: "date" },
        { name: "position", type: "number", onlyInt: true },
        relation("created_by", users.id),
        created,
        updated,
      ],
      indexes: [
        'CREATE INDEX idx_tasks_group ON tasks ("group", assignee)',
        "CREATE INDEX idx_tasks_due ON tasks (due_at)",
      ],
      listRule: member("group"),
      viewRule: member("group"),
      createRule: `${member("group")} && created_by = @request.auth.id`,
      updateRule: `${member("group")} && ${unchanged("group", "created_by")}`,
      deleteRule: member("group"),
    });
    app.save(tasks);
    // Self-relation: the occurrence this one continues (a completed repeating task).
    tasks.fields.add(new RelationField({ name: "repeat_of", collectionId: tasks.id, maxSelect: 1 }));
    tasks.addIndex("idx_tasks_repeat_of", false, "repeat_of", "");
    tasks.updateRule = `${member("group")} && ${unchanged("group", "created_by", "repeat_of")}`;
    app.save(tasks);

    const steps = new Collection({
      type: "base",
      name: "task_steps",
      fields: [
        relation("task", tasks.id, { required: true, cascadeDelete: true }),
        text("text", 1, 200),
        { name: "done", type: "bool" },
        { name: "position", type: "number", onlyInt: true },
      ],
      indexes: ["CREATE INDEX idx_steps_task ON task_steps (task)"],
      listRule: member("task.group"),
      viewRule: member("task.group"),
      createRule: member("task.group"),
      updateRule: `${member("task.group")} && ${unchanged("task")}`,
      deleteRule: member("task.group"),
    });
    app.save(steps);

    const comments = new Collection({
      type: "base",
      name: "task_comments",
      fields: [
        relation("task", tasks.id, { required: true, cascadeDelete: true }),
        relation("user", users.id, { required: true, cascadeDelete: true }),
        text("body", 1, 2000),
        created,
      ],
      indexes: ["CREATE INDEX idx_comments_task ON task_comments (task)"],
      listRule: member("task.group"),
      viewRule: member("task.group"),
      createRule: `${member("task.group")} && user = @request.auth.id`,
      updateRule: `user = @request.auth.id && ${unchanged("task", "user")}`,
      deleteRule: "user = @request.auth.id",
    });
    app.save(comments);

    const notifications = new Collection({
      type: "base",
      name: "notifications",
      fields: [
        relation("user", users.id, { required: true, cascadeDelete: true }),
        relation("group", groups.id, { cascadeDelete: true }),
        {
          name: "type",
          type: "select",
          required: true,
          maxSelect: 1,
          values: ["assigned", "reminder", "done", "comment", "daily_digest"],
        },
        relation("task", tasks.id, { cascadeDelete: true }),
        { name: "payload", type: "json", maxSize: 4000 },
        { name: "read_at", type: "date" },
        { name: "responded_at", type: "date" },
        { name: "pushed_at", type: "date" },
        // Reminders and digests: one per task/person/time, even if the clock runs twice.
        text("dedupe_key", 0, 200),
        created,
      ],
      indexes: [
        "CREATE INDEX idx_notifications_user ON notifications (user, created)",
        "CREATE INDEX idx_notifications_pushed ON notifications (pushed_at, created)",
        "CREATE UNIQUE INDEX idx_notifications_dedupe ON notifications (dedupe_key) WHERE dedupe_key != ''",
      ],
      listRule: "user = @request.auth.id",
      viewRule: "user = @request.auth.id",
      createRule: null,
      updateRule: `user = @request.auth.id && ${unchanged("user", "group", "type", "task", "payload", "pushed_at", "dedupe_key")}`,
      deleteRule: "user = @request.auth.id",
    });
    app.save(notifications);

    const subscriptions = new Collection({
      type: "base",
      name: "push_subscriptions",
      fields: [
        relation("user", users.id, { required: true, cascadeDelete: true }),
        { name: "endpoint", type: "url", required: true },
        text("p256dh", 1, 200),
        text("auth", 1, 100),
        created,
      ],
      indexes: [
        "CREATE UNIQUE INDEX idx_push_endpoint ON push_subscriptions (endpoint)",
        "CREATE INDEX idx_push_user ON push_subscriptions (user)",
      ],
      listRule: "user = @request.auth.id",
      viewRule: "user = @request.auth.id",
      createRule: "user = @request.auth.id",
      updateRule: null,
      deleteRule: "user = @request.auth.id",
    });
    app.save(subscriptions);

    const prefs = new Collection({
      type: "base",
      name: "notification_prefs",
      fields: [
        relation("user", users.id, { required: true, cascadeDelete: true }),
        { name: "on_assign", type: "bool" },
        { name: "on_remind", type: "bool" },
        { name: "on_done", type: "bool" },
        { name: "on_comment", type: "bool" },
        { name: "daily_digest", type: "bool" },
        // -1: no reminder by default.
        { name: "default_remind_minutes", type: "number", onlyInt: true, min: -1, max: 10080 },
        text("quiet_from", 0, 5, { pattern: "^([01][0-9]|2[0-3]):[0-5][0-9]$" }),
        text("quiet_to", 0, 5, { pattern: "^([01][0-9]|2[0-3]):[0-5][0-9]$" }),
      ],
      indexes: ["CREATE UNIQUE INDEX idx_prefs_user ON notification_prefs (user)"],
      listRule: "user = @request.auth.id",
      viewRule: "user = @request.auth.id",
      createRule: "user = @request.auth.id",
      updateRule: `user = @request.auth.id && ${unchanged("user")}`,
      deleteRule: null,
    });
    app.save(prefs);

    // Server-side settings read by the hooks (the clock's URL and secret). No API access.
    const config = new Collection({
      type: "base",
      name: "app_config",
      fields: [text("key", 1, 100), text("value", 0, 2000)],
      indexes: ["CREATE UNIQUE INDEX idx_app_config_key ON app_config (key)"],
    });
    app.save(config);

    const settings = app.settings();
    settings.meta.appName = "WeDo";
    // «Guardar categorías» and bulk updates go in one transaction.
    settings.batch.enabled = true;
    settings.batch.maxRequests = 100;
    app.save(settings);
  },
  (app) => {
    for (const name of [
      "app_config",
      "notification_prefs",
      "push_subscriptions",
      "notifications",
      "task_comments",
      "task_steps",
      "tasks",
      "categories",
      "group_members",
      "groups",
    ]) {
      app.delete(app.findCollectionByNameOrId(name));
    }
  },
);
