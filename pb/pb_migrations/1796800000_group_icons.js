/// <reference path="../pb_data/types.d.ts" />

/**
 * A group has an icon: one emoji, picked from the keyboard as in WhatsApp
 * (empty: its initial). The app checks it's a single emoji (isEmoji in
 * src/lib/group-icons.ts). Any member can rename the group or change its
 * icon, never its invite code or creator.
 */
migrate(
  (app) => {
    const groups = app.findCollectionByNameOrId("groups");
    groups.fields.add(new TextField({ name: "icon", max: 32 }));
    groups.updateRule =
      '@request.auth.id != "" && group_members_via_group.user ?= @request.auth.id && @request.body.invite_code:isset = false && @request.body.created_by:isset = false';
    app.save(groups);
  },
  (app) => {
    const groups = app.findCollectionByNameOrId("groups");
    groups.fields.removeByName("icon");
    groups.updateRule = null;
    app.save(groups);
  },
);
