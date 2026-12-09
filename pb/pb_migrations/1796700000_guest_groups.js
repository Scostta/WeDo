/// <reference path="../pb_data/types.d.ts" />

/**
 * Groups without email (like Tricount):
 * - every participant is a user from the start (a «guest» with a made-up
 *   email that is never sent to); `group_members.joined_at` empty = nobody has
 *   taken that participant yet from a device;
 * - no more login by email code;
 * - `device_links`: one-time codes to open your account on another device
 *   (they last 10 minutes from `created`, by PocketBase's clock).
 * All of it is written by the service account through the routes in
 * pb_hooks (claim, release, device link), never directly by a person.
 */
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    users.otp.enabled = false;
    app.save(users);

    const members = app.findCollectionByNameOrId("group_members");
    members.fields.add(new DateField({ name: "joined_at" }));
    members.updateRule =
      'user = @request.auth.id && @request.body.group:isset = false && @request.body.user:isset = false && @request.body.role:isset = false && @request.body.joined_at:isset = false';
    app.save(members);
    // Everyone who is already in a group took their place long ago.
    app.db().newQuery("UPDATE group_members SET joined_at = created WHERE joined_at = '' OR joined_at IS NULL").execute();

    const links = new Collection({
      type: "base",
      name: "device_links",
      fields: [
        { name: "user", type: "relation", collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true },
        { name: "code_hash", type: "text", required: true, min: 64, max: 64, pattern: "^[0-9a-f]{64}$" },
        { name: "used_at", type: "date" },
        { name: "created", type: "autodate", onCreate: true, onUpdate: false },
      ],
      indexes: [
        "CREATE UNIQUE INDEX idx_device_links_code ON device_links (code_hash)",
        "CREATE INDEX idx_device_links_user ON device_links (user)",
      ],
      // No API access: only the service account.
    });
    app.save(links);
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId("device_links"));

    const members = app.findCollectionByNameOrId("group_members");
    members.fields.removeByName("joined_at");
    members.updateRule =
      'user = @request.auth.id && @request.body.group:isset = false && @request.body.user:isset = false && @request.body.role:isset = false';
    app.save(members);

    const users = app.findCollectionByNameOrId("users");
    users.otp.enabled = true;
    app.save(users);
  },
);
