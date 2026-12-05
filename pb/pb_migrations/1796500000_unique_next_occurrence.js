/// <reference path="../pb_data/types.d.ts" />

/**
 * A repeating task has at most one next occurrence: two people completing it
 * at the same time can't both create one (the second create fails and the app
 * takes it as «already there»). Replaces the plain index on repeat_of.
 */
migrate(
  (app) => {
    const tasks = app.findCollectionByNameOrId("tasks");
    tasks.removeIndex("idx_tasks_repeat_of");
    tasks.addIndex("idx_tasks_repeat_of", true, "repeat_of", "repeat_of != ''");
    app.save(tasks);
  },
  (app) => {
    const tasks = app.findCollectionByNameOrId("tasks");
    tasks.removeIndex("idx_tasks_repeat_of");
    tasks.addIndex("idx_tasks_repeat_of", false, "repeat_of", "");
    app.save(tasks);
  },
);
