/// <reference path="../pb_data/types.d.ts" />

/**
 * A task can be left unassigned (empty assignee: «Sin asignar»), for whoever
 * can do it. Whoever completes it takes it, and its points (pb_hooks).
 */
migrate(
  (app) => {
    const tasks = app.findCollectionByNameOrId("tasks");
    tasks.fields.getByName("assignee").required = false;
    app.save(tasks);
  },
  (app) => {
    // Back to required: unassigned tasks go to whoever created them.
    app
      .db()
      .newQuery("UPDATE tasks SET assignee = created_by WHERE (assignee = '' OR assignee IS NULL) AND created_by != ''")
      .execute();
    const tasks = app.findCollectionByNameOrId("tasks");
    tasks.fields.getByName("assignee").required = true;
    app.save(tasks);
  },
);
