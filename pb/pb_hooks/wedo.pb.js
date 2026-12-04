/// <reference path="../pb_data/types.d.ts" />

/**
 * WeDo's two server-side rules that API rules can't express. All the rest of
 * the logic (notifications, reminders, push) lives in the Next app.
 *
 * Note: each handler runs in its own scope; nothing outside it is visible.
 */

// A task's assignee is a member of its group, and its category belongs to the
// same group (the old foreign keys). Runs on every save, from any client.
onRecordValidate((e) => {
  const task = e.record;
  const group = task.getString("group");

  try {
    e.app.findFirstRecordByFilter("group_members", "group = {:group} && user = {:user}", {
      group,
      user: task.getString("assignee"),
    });
  } catch (_) {
    throw new BadRequestError("The assignee isn't a member of the task's group.");
  }

  const categoryId = task.getString("category");
  if (categoryId) {
    let category;
    try {
      category = e.app.findRecordById("categories", categoryId);
    } catch (_) {
      throw new BadRequestError("Unknown category.");
    }
    if (category.getString("group") !== group) {
      throw new BadRequestError("The category belongs to another group.");
    }
  }

  e.next();
}, "tasks");

// The every-minute clock: asks the app to create due reminders and digests and
// to send pending pushes (POST /api/cron/tick, idempotent). Off until
// app_config has `cron_url` and `cron_secret` (see docs/deploy.md).
cronAdd("wedo_tick", "* * * * *", () => {
  let url = "";
  let secret = "";
  try {
    url = $app.findFirstRecordByData("app_config", "key", "cron_url").getString("value");
    secret = $app.findFirstRecordByData("app_config", "key", "cron_secret").getString("value");
  } catch (_) {
    return;
  }
  if (!url || !secret) return;

  try {
    const res = $http.send({
      url,
      method: "POST",
      headers: { Authorization: "Bearer " + secret, "Content-Type": "application/json" },
      body: "{}",
      timeout: 50,
    });
    if (res.statusCode !== 200) {
      $app.logger().warn("wedo tick failed", "status", res.statusCode, "body", toString(res.body).slice(0, 200));
    }
  } catch (err) {
    $app.logger().warn("wedo tick error", "error", String(err));
  }
});
