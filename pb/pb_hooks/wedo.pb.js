/// <reference path="../pb_data/types.d.ts" />

/**
 * What API rules can't express: the task check, the routes that hand out
 * participants and sessions (transactions), and the every-minute clock. All
 * the rest of the logic (notifications, reminders, push) lives in the Next app.
 *
 * Note: each handler runs in its own scope; nothing outside it is visible.
 */

// A task's assignee (if any: empty is «Sin asignar») is a member of its group,
// and its category belongs to the same group (the old foreign keys). Runs on
// every save, from any client.
onRecordValidate((e) => {
  const task = e.record;
  const group = task.getString("group");

  // Points: 1 (normal, also when not given), 3 (big) or 5 (very big).
  const points = task.getInt("points");
  if (!points) task.set("points", 1);
  else if ([1, 3, 5].indexOf(points) < 0) throw new BadRequestError("Points must be 1, 3 or 5.");

  const assignee = task.getString("assignee");
  if (assignee) {
    try {
      e.app.findFirstRecordByFilter("group_members", "group = {:group} && user = {:user}", { group, user: assignee });
    } catch (_) {
      throw new BadRequestError("The assignee isn't a member of the task's group.");
    }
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

// ---------------------------------------------------------------------------
// Rewards and points (docs/premios.md)
// ---------------------------------------------------------------------------

// A done task keeps its points and assignee (to change them, mark it pending first).
// Completing an unassigned task takes it: it's yours, and so are its points.
onRecordUpdateRequest((e) => {
  if (e.hasSuperuserAuth()) return e.next();
  const before = e.record.original();
  if (!before.getString("done_at") && e.record.getString("done_at") && !e.record.getString("assignee") && e.auth) {
    e.record.set("assignee", e.auth.id);
  }
  const stillDone = before.getString("done_at") && e.record.getString("done_at");
  if (
    stillDone &&
    (e.record.getInt("points") !== before.getInt("points") ||
      e.record.getString("assignee") !== before.getString("assignee"))
  ) {
    throw new BadRequestError("A done task can't change its points or assignee. Mark it pending first.");
  }
  e.next();
}, "tasks");

// Completing a task gives its points; marking it pending takes them back.
// On every save (any client, and the routes): only the done/pending switch counts.
onRecordUpdate((e) => {
  const wasDone = !!e.record.original().getString("done_at");
  e.next();
  const isDone = !!e.record.getString("done_at");
  if (wasDone === isDone) return;
  const lib = require(`${__hooks}/wedo_lib.js`);
  if (isDone) lib.awardTask(e.app, e.record);
  else lib.revertTask(e.app, e.record);
}, "tasks");

// Deleting a done task doesn't take its points away: its events stay, without the task.
onRecordDelete((e) => {
  for (const event of e.app.findRecordsByFilter("point_events", "task = {:task}", "", 0, 0, { task: e.record.id })) {
    event.set("task", "");
    e.app.save(event);
  }
  e.next();
}, "tasks");

// A reward: 5–100 points in steps of 5, and «only for» someone of its group.
onRecordValidate((e) => {
  const lib = require(`${__hooks}/wedo_lib.js`);
  const cost = e.record.getInt("cost");
  if (cost < 5 || cost > 100 || cost % 5 !== 0) throw new BadRequestError("The cost goes from 5 to 100, in steps of 5.");
  const onlyFor = e.record.getString("only_for");
  if (onlyFor && !lib.isMember(e.app, e.record.getString("group"), onlyFor)) {
    throw new BadRequestError("«Only for» must be someone of the group.");
  }
  e.next();
}, "rewards");

// Its price: only whoever proposed it or an admin, and the group is told.
onRecordUpdateRequest((e) => {
  const lib = require(`${__hooks}/wedo_lib.js`);
  const before = e.record.original();
  const oldCost = before.getInt("cost");
  const newCost = e.record.getInt("cost");
  const me = e.auth ? e.auth.id : "";
  const group = e.record.getString("group");
  if (oldCost !== newCost && !e.hasSuperuserAuth()) {
    if (me !== before.getString("created_by") && !lib.isAdmin(e.app, group, me)) {
      throw new ForbiddenError("Only whoever proposed the reward or an admin changes its price.");
    }
  }
  e.next();
  if (oldCost !== newCost) {
    lib.notify(
      e.app,
      lib.othersInGroup(e.app, group, me),
      group,
      "reward_price_changed",
      {
        rewardId: e.record.id,
        title: e.record.getString("title"),
        oldCost,
        newCost,
        by: me ? lib.displayName(e.app, group, me) : "",
      },
      "price:" + e.record.id + ":" + oldCost + ">" + newCost + ":" + Date.now(),
    );
  }
}, "rewards");

// Deleting a reward: whoever proposed it or an admin.
onRecordDeleteRequest((e) => {
  if (e.hasSuperuserAuth()) return e.next();
  const lib = require(`${__hooks}/wedo_lib.js`);
  const me = e.auth ? e.auth.id : "";
  if (me !== e.record.getString("created_by") && !lib.isAdmin(e.app, e.record.getString("group"), me)) {
    throw new ForbiddenError("Only whoever proposed the reward or an admin deletes it.");
  }
  e.next();
}, "rewards");

// «Confirmar tareas antes de dar puntos»: only admins switch it.
onRecordUpdateRequest((e) => {
  if (e.hasSuperuserAuth()) return e.next();
  const lib = require(`${__hooks}/wedo_lib.js`);
  const changed = e.record.getBool("confirm_points") !== e.record.original().getBool("confirm_points");
  if (changed && !lib.isAdmin(e.app, e.record.id, e.auth ? e.auth.id : "")) {
    throw new ForbiddenError("Only an admin changes whether tasks are confirmed.");
  }
  e.next();
}, "groups");

// «Confirmar»: someone else than the assignee confirms a done task, and its
// points are given (groups with confirm_points). Once per completion: if the
// task already gave points, 409. Everyone's «Confirmar» notice is answered.
// 403 the assignee · 409 the group doesn't confirm, the task isn't done, or it's confirmed.
routerAdd(
  "POST",
  "/api/wedo/tasks/{id}/confirm",
  (e) => {
    const lib = require(`${__hooks}/wedo_lib.js`);
    const me = e.auth.id;
    const taskId = lib.id(e.request.pathValue("id"), "task");
    let result = {};

    e.app.runInTransaction((txApp) => {
      let task;
      try {
        task = txApp.findRecordById("tasks", taskId);
      } catch (_) {
        throw new NotFoundError("Unknown task.");
      }
      const groupId = task.getString("group");
      if (!lib.isMember(txApp, groupId, me)) throw new NotFoundError("Unknown task.");
      const assignee = task.getString("assignee");
      if (assignee === me) throw new ForbiddenError("Someone else confirms your task.");
      if (!txApp.findRecordById("groups", groupId).getBool("confirm_points")) {
        throw new ApiError(409, "This group doesn't confirm tasks.", {});
      }
      if (!task.getString("done_at") || !assignee) throw new ApiError(409, "The task isn't done.", {});

      const row = new DynamicModel({ total: 0 });
      txApp
        .db()
        .newQuery("SELECT COALESCE(SUM(delta), 0) AS total FROM point_events WHERE task = {:task}")
        .bind({ task: taskId })
        .one(row);
      if (row.total !== 0) throw new ApiError(409, "Already confirmed.", {});

      const points = task.getInt("points") || 1;
      lib.addEvent(txApp, { group: groupId, user: assignee, delta: points, reason: "task_done", task: taskId });
      const asked = txApp.findRecordsByFilter(
        "notifications",
        "task = {:task} && type = 'points_to_confirm' && responded_at = ''",
        "",
        0,
        0,
        { task: taskId },
      );
      for (const n of asked) {
        n.set("responded_at", new DateTime());
        txApp.save(n);
      }
      result = { points, user: assignee };
    });
    return e.json(200, result);
  },
  $apis.requireAuth("users"),
);

// Redeem a reward, as the signed-in person. In one transaction: the balance is
// read and spent inside it, so two taps can't spend the same points twice.
// 400 not enough points · 403 not yours / not in the group · 409 no longer available.
routerAdd(
  "POST",
  "/api/wedo/rewards/{id}/redeem",
  (e) => {
    const lib = require(`${__hooks}/wedo_lib.js`);
    const me = e.auth.id;
    const rewardId = lib.id(e.request.pathValue("id"), "reward");
    let result = {};

    e.app.runInTransaction((txApp) => {
      let reward;
      try {
        reward = txApp.findRecordById("rewards", rewardId);
      } catch (_) {
        throw new NotFoundError("Unknown reward.");
      }
      const group = reward.getString("group");
      if (!lib.isMember(txApp, group, me)) throw new NotFoundError("Unknown reward.");
      if (reward.getBool("archived")) throw new ApiError(409, "This reward is no longer available.", {});
      const onlyFor = reward.getString("only_for");
      if (onlyFor && onlyFor !== me) throw new ForbiddenError("This reward is for someone else.");
      const cost = reward.getInt("cost");
      const have = lib.balance(txApp, group, me);
      if (have < cost) throw new BadRequestError("Not enough points.");

      const redemption = new Record(txApp.findCollectionByNameOrId("reward_redemptions"));
      redemption.load({
        group,
        reward: reward.id,
        user: me,
        title: reward.getString("title"),
        cost,
        status: "pending",
      });
      txApp.save(redemption);
      lib.addEvent(txApp, { group, user: me, delta: -cost, reason: "redeem", redemption: redemption.id });
      if (!reward.getBool("repeatable")) {
        reward.set("archived", true);
        txApp.save(reward);
      }
      lib.notify(
        txApp,
        lib.othersInGroup(txApp, group, me),
        group,
        "reward_redeemed",
        { redemptionId: redemption.id, title: reward.getString("title"), cost, by: lib.displayName(txApp, group, me) },
        "redeem:" + redemption.id,
      );
      result = { redemption: redemption.id, balance: have - cost };
    });
    return e.json(200, result);
  },
  $apis.requireAuth("users"),
);

// «Ya se lo he dado»: someone else of the group (not whoever redeemed it).
routerAdd(
  "POST",
  "/api/wedo/redemptions/{id}/deliver",
  (e) => {
    const lib = require(`${__hooks}/wedo_lib.js`);
    const me = e.auth.id;
    const redemptionId = lib.id(e.request.pathValue("id"), "redemption");

    e.app.runInTransaction((txApp) => {
      let r;
      try {
        r = txApp.findRecordById("reward_redemptions", redemptionId);
      } catch (_) {
        throw new NotFoundError("Unknown redemption.");
      }
      const group = r.getString("group");
      if (!lib.isMember(txApp, group, me)) throw new NotFoundError("Unknown redemption.");
      if (r.getString("user") === me) throw new ForbiddenError("Someone else gives you your reward.");
      if (r.getString("status") !== "pending") throw new ApiError(409, "Already delivered or cancelled.", {});
      r.set("status", "delivered");
      r.set("delivered_by", me);
      r.set("delivered_at", new DateTime());
      txApp.save(r);
      lib.notify(
        txApp,
        [r.getString("user")],
        group,
        "reward_delivered",
        { redemptionId: r.id, title: r.getString("title"), by: lib.displayName(txApp, group, me) },
        "delivered:" + r.id,
      );
    });
    return e.json(200, { ok: true });
  },
  $apis.requireAuth("users"),
);

// Cancel my own redemption while it's pending: the points come back, and a
// one-time reward is available again.
routerAdd(
  "POST",
  "/api/wedo/redemptions/{id}/cancel",
  (e) => {
    const lib = require(`${__hooks}/wedo_lib.js`);
    const me = e.auth.id;
    const redemptionId = lib.id(e.request.pathValue("id"), "redemption");
    let result = {};

    e.app.runInTransaction((txApp) => {
      let r;
      try {
        r = txApp.findRecordById("reward_redemptions", redemptionId);
      } catch (_) {
        throw new NotFoundError("Unknown redemption.");
      }
      const group = r.getString("group");
      if (!lib.isMember(txApp, group, me)) throw new NotFoundError("Unknown redemption.");
      if (r.getString("user") !== me) throw new ForbiddenError("Only whoever redeemed it cancels it.");
      if (r.getString("status") !== "pending") throw new ApiError(409, "Already delivered or cancelled.", {});
      r.set("status", "cancelled");
      txApp.save(r);
      lib.addEvent(txApp, { group, user: me, delta: r.getInt("cost"), reason: "redeem_cancel", redemption: r.id });
      const rewardId = r.getString("reward");
      if (rewardId) {
        try {
          const reward = txApp.findRecordById("rewards", rewardId);
          if (reward.getBool("archived") && !reward.getBool("repeatable")) {
            reward.set("archived", false);
            txApp.save(reward);
          }
        } catch (_) {
          // The reward was deleted: nothing to bring back.
        }
      }
      result = { balance: lib.balance(txApp, group, me) };
    });
    return e.json(200, result);
  },
  $apis.requireAuth("users"),
);

// ---------------------------------------------------------------------------
// OAuth for the Claude connector (see 1797000000_oauth.js). Service account
// only, in transactions. Expiry is always PocketBase's clock, never the app's.
// ---------------------------------------------------------------------------

// An authorization code lasts 5 minutes from now, whatever the app sends.
onRecordCreate((e) => {
  e.record.set("expires_at", new Date(Date.now() + 5 * 60 * 1000).toISOString());
  e.record.set("used_at", "");
  e.next();
}, "oauth_codes");

// Uses an authorization code once: `{codeHash}` → what it was issued for.
// 404 if unknown, used or expired (two token requests can't both use it).
routerAdd(
  "POST",
  "/api/wedo/oauth/code",
  (e) => {
    const hash = require(`${__hooks}/wedo_lib.js`).body(e).codeHash;
    if (typeof hash !== "string" || !/^[0-9a-f]{64}$/.test(hash)) throw new BadRequestError("Invalid code.");
    let result = {};
    e.app.runInTransaction((txApp) => {
      let code;
      try {
        code = txApp.findFirstRecordByFilter("oauth_codes", "code_hash = {:hash} && used_at = '' && expires_at > @now", {
          hash,
        });
      } catch (_) {
        throw new NotFoundError("Unknown code.");
      }
      code.set("used_at", new DateTime());
      txApp.save(code);
      result = {
        user: code.getString("user"),
        clientId: code.getString("client_id"),
        clientName: code.getString("client_name"),
        redirectUri: code.getString("redirect_uri"),
        codeChallenge: code.getString("code_challenge"),
        scope: code.getString("scope"),
        resource: code.getString("resource"),
      };
    });
    return e.json(200, result);
  },
  $apis.requireSuperuserAuth(),
);

// A new connection: `{user, clientId, clientName, scope, accessHash, refreshHash}`.
// Access lasts 1 hour; refresh, 60 days. → `{expiresIn}` (seconds).
routerAdd(
  "POST",
  "/api/wedo/oauth/grant",
  (e) => {
    const lib = require(`${__hooks}/wedo_lib.js`);
    const data = lib.body(e);
    const user = lib.id(data.user, "user");
    const row = new Record(e.app.findCollectionByNameOrId("oauth_tokens"));
    row.load({
      user,
      client_id: String(data.clientId || ""),
      client_name: String(data.clientName || ""),
      scope: String(data.scope || ""),
      access_hash: String(data.accessHash || ""),
      refresh_hash: String(data.refreshHash || ""),
      access_expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      refresh_expires_at: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString(),
      last_used_at: new DateTime(),
    });
    e.app.save(row);
    return e.json(200, { id: row.id, expiresIn: 3600 });
  },
  $apis.requireSuperuserAuth(),
);

// Rotates a connection's tokens: `{refreshHash, accessHash, newRefreshHash}`.
// The old refresh token stops working in the same step. 404 if unknown,
// revoked or expired (the app answers invalid_grant).
routerAdd(
  "POST",
  "/api/wedo/oauth/refresh",
  (e) => {
    const data = require(`${__hooks}/wedo_lib.js`).body(e);
    const valid = (h) => typeof h === "string" && /^[0-9a-f]{64}$/.test(h);
    if (!valid(data.refreshHash) || !valid(data.accessHash) || !valid(data.newRefreshHash)) {
      throw new BadRequestError("Invalid token.");
    }
    let result = {};
    e.app.runInTransaction((txApp) => {
      let row;
      try {
        row = txApp.findFirstRecordByFilter(
          "oauth_tokens",
          "refresh_hash = {:hash} && revoked_at = '' && refresh_expires_at > @now",
          { hash: data.refreshHash },
        );
      } catch (_) {
        throw new NotFoundError("Unknown token.");
      }
      row.set("access_hash", data.accessHash);
      row.set("refresh_hash", data.newRefreshHash);
      row.set("access_expires_at", new Date(Date.now() + 60 * 60 * 1000).toISOString());
      row.set("refresh_expires_at", new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString());
      row.set("last_used_at", new DateTime());
      txApp.save(row);
      result = { id: row.id, user: row.getString("user"), clientId: row.getString("client_id"), scope: row.getString("scope"), expiresIn: 3600 };
    });
    return e.json(200, result);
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
