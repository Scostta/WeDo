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
  return member;
}

module.exports = { body, id, isMember, memberships, moveInGroup };
