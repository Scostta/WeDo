/// <reference path="../pb_data/types.d.ts" />

/**
 * What API rules can't express: the task check, the routes that hand out
 * participants and sessions (transactions), and the every-minute clock. All
 * the rest of the logic (notifications, reminders, push) lives in the Next app.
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

// ---------------------------------------------------------------------------
// Participants and sessions without email. Only the app's service account
// (a superuser) calls these, after checking who is asking. Each one runs in a
// transaction, so two people taking the same participant can't both win.
// ---------------------------------------------------------------------------

// A normal, renewable session token for a person: `{user}` → `{token}`.
routerAdd(
  "POST",
  "/api/wedo/token",
  (e) => {
    const lib = require(`${__hooks}/wedo_lib.js`);
    const user = e.app.findRecordById("users", lib.id(lib.body(e).user, "user"));
    return e.json(200, { token: user.newAuthToken() });
  },
  $apis.requireSuperuserAuth(),
);

// Takes a free participant (`joined_at` empty). Without `into`: this device
// becomes that participant (returns its token). With `into` (someone already
// signed in): the participant is merged into them in that group and deleted.
// 409 if someone took it first or `into` is already in the group.
routerAdd(
  "POST",
  "/api/wedo/claim",
  (e) => {
    const lib = require(`${__hooks}/wedo_lib.js`);
    const data = lib.body(e);
    const memberId = lib.id(data.member, "member");
    const into = data.into ? lib.id(data.into, "into") : "";
    let userId = "";

    e.app.runInTransaction((txApp) => {
      const member = txApp.findRecordById("group_members", memberId);
      if (member.getString("joined_at")) throw new ApiError(409, "Already taken.", {});
      const groupId = member.getString("group");
      const guest = member.getString("user");

      if (!into) {
        member.set("joined_at", new DateTime());
        txApp.save(member);
        userId = guest;
        return;
      }

      if (lib.isMember(txApp, groupId, into)) throw new ApiError(409, "Already in the group.", {});
      txApp.findRecordById("users", into);
      const moved = lib.moveInGroup(txApp, groupId, guest, into);
      moved.set("joined_at", new DateTime());
      txApp.save(moved);
      // A participant only ever belongs to the group it was created for.
      if (lib.memberships(txApp, guest) === 0) txApp.delete(txApp.findRecordById("users", guest));
      userId = into;
    });

    const user = e.app.findRecordById("users", userId);
    return e.json(200, into ? { user: userId } : { user: userId, token: user.newAuthToken() });
  },
  $apis.requireSuperuserAuth(),
);

// «Ha cambiado de móvil»: the participant is free again in that group. Their
// data in the group goes to `guest` (a new user the app has just created, in
// no group), so whoever takes it gets nothing of the person's other groups.
routerAdd(
  "POST",
  "/api/wedo/release",
  (e) => {
    const lib = require(`${__hooks}/wedo_lib.js`);
    const data = lib.body(e);
    const memberId = lib.id(data.member, "member");
    const guest = lib.id(data.guest, "guest");

    e.app.runInTransaction((txApp) => {
      const member = txApp.findRecordById("group_members", memberId);
      if (!member.getString("joined_at")) throw new ApiError(409, "Already free.", {});
      txApp.findRecordById("users", guest);
      if (lib.memberships(txApp, guest) > 0) throw new BadRequestError("The guest is already in a group.");
      const moved = lib.moveInGroup(txApp, member.getString("group"), member.getString("user"), guest);
      moved.set("joined_at", "");
      txApp.save(moved);
    });
    return e.json(200, { ok: true });
  },
  $apis.requireSuperuserAuth(),
);

// Uses a one-time device code (`{codeHash}`: its sha256) → `{user, token}`.
// 404 if it doesn't exist, was used or is older than 10 minutes (by this
// server's clock, so the app's clock doesn't matter).
routerAdd(
  "POST",
  "/api/wedo/device-link",
  (e) => {
    const lib = require(`${__hooks}/wedo_lib.js`);
    const hash = lib.body(e).codeHash;
    if (typeof hash !== "string" || !/^[0-9a-f]{64}$/.test(hash)) throw new BadRequestError("Invalid code.");
    let userId = "";

    e.app.runInTransaction((txApp) => {
      // Dates are stored as "2026-12-09 10:00:00.000Z": they compare as text.
      const since = new Date(Date.now() - 10 * 60 * 1000).toISOString().replace("T", " ");
      let link;
      try {
        link = txApp.findFirstRecordByFilter(
          "device_links",
          "code_hash = {:hash} && used_at = '' && created > {:since}",
          { hash, since },
        );
      } catch (_) {
        throw new NotFoundError("Unknown code.");
      }
      link.set("used_at", new DateTime());
      txApp.save(link);
      userId = link.getString("user");
    });

    const user = e.app.findRecordById("users", userId);
    return e.json(200, { user: userId, token: user.newAuthToken() });
  },
  $apis.requireSuperuserAuth(),
);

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
