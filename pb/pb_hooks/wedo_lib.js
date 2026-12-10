/// <reference path="../pb_data/types.d.ts" />

/**
 * Shared by the routes in wedo.pb.js (each handler runs in its own scope, so
 * they `require` this file). Not a hook file itself: it doesn't end in .pb.js.
 */

/** The JSON body of the request, or {}. */
function body(e) {
  return e.requestInfo().body || {};
}

/** The id in `value`, or a 400. */
function id(value, name) {
  if (typeof value !== "string" || !/^[a-z0-9]{15}$/.test(value)) {
    throw new BadRequestError("Missing or invalid " + name + ".");
  }
  return value;
}

function isMember(app, groupId, userId) {
  try {
    app.findFirstRecordByFilter("group_members", "group = {:group} && user = {:user}", {
      group: groupId,
      user: userId,
    });
    return true;
  } catch (_) {
    return false;
  }
}

function memberships(app, userId) {
  return app.findRecordsByFilter("group_members", "user = {:user}", "", 0, 0, { user: userId }).length;
}

/**
 * Everything of `from` inside one group goes to `to`: the membership (first:
 * the tasks hook checks the assignee is in the group), tasks assigned to or
 * created by them, their comments and notifications, and the group's creator.
 */
function moveInGroup(app, groupId, from, to) {
  const member = app.findFirstRecordByFilter("group_members", "group = {:group} && user = {:user}", {
    group: groupId,
    user: from,
  });
  member.set("user", to);
  app.save(member);

  const params = { group: groupId, user: from };
  const tasks = app.findRecordsByFilter(
    "tasks",
    "group = {:group} && (assignee = {:user} || created_by = {:user})",
    "",
    0,
    0,
    params,
  );
  for (const task of tasks) {
    if (task.getString("assignee") === from) task.set("assignee", to);
    if (task.getString("created_by") === from) task.set("created_by", to);
    app.save(task);
  }

  const comments = app.findRecordsByFilter("task_comments", "task.group = {:group} && user = {:user}", "", 0, 0, params);
  for (const comment of comments) {
    comment.set("user", to);
    app.save(comment);
  }

  const notifications = app.findRecordsByFilter("notifications", "group = {:group} && user = {:user}", "", 0, 0, params);
  for (const notification of notifications) {
    notification.set("user", to);
    app.save(notification);
  }

  const group = app.findRecordById("groups", groupId);
  if (group.getString("created_by") === from) {
    group.set("created_by", to);
    app.save(group);
  }

  // Points, redemptions and rewards follow the person too (their balance in this group).
  for (const event of app.findRecordsByFilter("point_events", "group = {:group} && user = {:user}", "", 0, 0, params)) {
    event.set("user", to);
    app.save(event);
  }
  const redemptions = app.findRecordsByFilter(
    "reward_redemptions",
    "group = {:group} && (user = {:user} || delivered_by = {:user})",
    "",
    0,
    0,
    params,
  );
  for (const r of redemptions) {
    if (r.getString("user") === from) r.set("user", to);
    if (r.getString("delivered_by") === from) r.set("delivered_by", to);
    app.save(r);
  }
  const rewards = app.findRecordsByFilter(
    "rewards",
    "group = {:group} && (created_by = {:user} || only_for = {:user})",
    "",
    0,
    0,
    params,
  );
  for (const reward of rewards) {
    if (reward.getString("created_by") === from) reward.set("created_by", to);
    if (reward.getString("only_for") === from) reward.set("only_for", to);
    app.save(reward);
  }
  return member;
}

// ---------------------------------------------------------------------------
// Rewards and points (docs/premios.md)
// ---------------------------------------------------------------------------

function isAdmin(app, groupId, userId) {
  try {
    app.findFirstRecordByFilter("group_members", "group = {:group} && user = {:user} && role = 'admin'", {
      group: groupId,
      user: userId,
    });
    return true;
  } catch (_) {
    return false;
  }
}

/** A person's balance in a group: the sum of their point events. */
function balance(app, groupId, userId) {
  const row = new DynamicModel({ total: 0 });
  app
    .db()
    .newQuery('SELECT COALESCE(SUM(delta), 0) AS total FROM point_events WHERE "group" = {:group} AND user = {:user}')
    .bind({ group: groupId, user: userId })
    .one(row);
  return row.total;
}

/** The name someone uses in a group («Alguien» if they're gone). */
function displayName(app, groupId, userId) {
  try {
    return app
      .findFirstRecordByFilter("group_members", "group = {:group} && user = {:user}", { group: groupId, user: userId })
      .getString("display_name");
  } catch (_) {
    return "Alguien";
  }
}

function addEvent(app, fields) {
  const event = new Record(app.findCollectionByNameOrId("point_events"));
  event.load(fields);
  app.save(event);
  return event;
}

/**
 * A notification for each of `users` (the push goes out with the clock).
 * `key` makes it idempotent: the same key twice is one notification.
 */
function notify(app, users, groupId, type, payload, key, taskId) {
  const collection = app.findCollectionByNameOrId("notifications");
  for (const user of users) {
    const dedupe = key + ":" + user;
    try {
      app.findFirstRecordByData("notifications", "dedupe_key", dedupe);
      continue;
    } catch (_) {}
    const n = new Record(collection);
    n.load({ user, group: groupId, type, payload, dedupe_key: dedupe, task: taskId || "" });
    app.save(n);
  }
}

/** Everyone in the group except `userId`. */
function othersInGroup(app, groupId, userId) {
  return app
    .findRecordsByFilter("group_members", "group = {:group} && user != {:user}", "", 0, 0, { group: groupId, user: userId })
    .map((m) => m.getString("user"));
}

/**
 * A task was completed: its points to the assignee. If the group confirms
 * first, nothing yet: everyone else is asked to confirm (each completion is
 * asked once, keyed by its done_at).
 */
function awardTask(app, task) {
  const group = app.findRecordById("groups", task.getString("group"));
  const assignee = task.getString("assignee");
  // Only the service account can complete a task nobody has: no one to give points to.
  if (!assignee) return;
  if (group.getBool("confirm_points")) {
    notify(
      app,
      othersInGroup(app, group.id, assignee),
      group.id,
      "points_to_confirm",
      { title: task.getString("title"), points: task.getInt("points") || 1, assignee: displayName(app, group.id, assignee) },
      "confirm:" + task.id + ":" + task.getString("done_at"),
      task.id,
    );
    return;
  }
  addEvent(app, {
    group: group.id,
    user: task.getString("assignee"),
    delta: task.getInt("points") || 1,
    reason: "task_done",
    task: task.id,
  });
}

/** A task was marked pending again: take back exactly what it gave, per person, never more. */
function revertTask(app, task) {
  const rows = arrayOf(new DynamicModel({ user: "", total: 0 }));
  app
    .db()
    .newQuery("SELECT user, SUM(delta) AS total FROM point_events WHERE task = {:task} GROUP BY user")
    .bind({ task: task.id })
    .all(rows);
  for (const row of rows) {
    if (!row.total) continue;
    addEvent(app, {
      group: task.getString("group"),
      user: row.user,
      delta: -row.total,
      reason: "task_undone",
      task: task.id,
    });
  }
}

module.exports = {
  body,
  id,
  isMember,
  memberships,
  moveInGroup,
  isAdmin,
  balance,
  displayName,
  addEvent,
  notify,
  othersInGroup,
  awardTask,
  revertTask,
};
