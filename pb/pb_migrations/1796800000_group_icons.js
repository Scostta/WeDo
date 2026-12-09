/// <reference path="../pb_data/types.d.ts" />

/**
 * A group has an icon (empty: its initial) and any member can rename it or
 * change the icon, never its invite code or creator. Keep the icon list in
 * sync with GROUP_ICONS in src/lib/group-icons.ts.
 */
const ICONS = [
  "house", "users", "heart", "baby", "dog", "cat", "plane", "luggage", "tent", "mountain", "palm", "car",
  "ship", "bike", "briefcase", "school", "food", "cart", "sport", "music", "games", "book", "plants", "party",
];

migrate(
  (app) => {
    const groups = app.findCollectionByNameOrId("groups");
    groups.fields.add(new SelectField({ name: "icon", maxSelect: 1, values: ICONS }));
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
