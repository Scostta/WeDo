/// <reference path="../pb_data/types.d.ts" />

/**
 * Everyone in a group sees its point events: Resumen › «Por persona» shows
 * each member's points of the week (docs/premios.md, «Puntos visibles para el
 * grupo, sin ranking»). Still nobody writes them through the API. Reading
 * one's own balance now has to filter by user.
 */
const MEMBER = '@request.auth.id != "" && group.group_members_via_group.user ?= @request.auth.id';
const OWN = "user = @request.auth.id";

migrate(
  (app) => {
    const events = app.findCollectionByNameOrId("point_events");
    events.listRule = MEMBER;
    events.viewRule = MEMBER;
    app.save(events);
  },
  (app) => {
    const events = app.findCollectionByNameOrId("point_events");
    events.listRule = OWN;
    events.viewRule = OWN;
    app.save(events);
  },
);
