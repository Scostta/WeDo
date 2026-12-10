/// <reference path="../pb_data/types.d.ts" />

/**
 * Profile photos: one per person (users.avatar), for all their groups.
 * - Only images the app makes (JPEG, PNG or WebP; the browser crops them to a
 *   256 px square), up to 1 MB. No SVG: it could carry scripts.
 * - Whoever shares a group with someone sees their user record (for the
 *   photo; the email stays hidden by emailVisibility).
 * - Each person changes only their own photo: every other field of the
 *   record is refused in the update rule.
 */
const SELF_OR_GROUPMATE =
  'id = @request.auth.id || (@request.auth.id != "" && group_members_via_user.group.group_members_via_group.user ?= @request.auth.id)';
const ONLY_THE_PHOTO = [
  'id = @request.auth.id',
  ...["email", "emailVisibility", "verified", "password", "passwordConfirm", "oldPassword", "name"].map(
    (f) => `@request.body.${f}:isset = false`,
  ),
].join(" && ");

migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    const avatar = users.fields.getByName("avatar");
    avatar.maxSize = 1024 * 1024;
    avatar.mimeTypes = ["image/jpeg", "image/png", "image/webp"];
    avatar.protected = false;
    users.listRule = SELF_OR_GROUPMATE;
    users.viewRule = SELF_OR_GROUPMATE;
    users.updateRule = ONLY_THE_PHOTO;
    app.save(users);
  },
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    const avatar = users.fields.getByName("avatar");
    avatar.maxSize = 0;
    avatar.mimeTypes = ["image/jpeg", "image/png", "image/svg+xml", "image/gif", "image/webp"];
    users.listRule = "id = @request.auth.id";
    users.viewRule = "id = @request.auth.id";
    users.updateRule = null;
    app.save(users);
  },
);
