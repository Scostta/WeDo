/// <reference path="../pb_data/types.d.ts" />

/** Six more category colors (12 in all). Keep in sync with CATEGORY_COLORS in src/lib/colors.ts. */
const OLD = ["teal", "amber", "slate", "pink", "indigo", "lime"];
const NEW = [...OLD, "orange", "cyan", "green", "sand", "brown", "olive"];

migrate(
  (app) => {
    const categories = app.findCollectionByNameOrId("categories");
    categories.fields.getByName("color").values = NEW;
    app.save(categories);
  },
  (app) => {
    // Categories with a new color go grey before the values are removed.
    app
      .db()
      .newQuery("UPDATE categories SET color = 'slate' WHERE color NOT IN ({:a}, {:b}, {:c}, {:d}, {:e}, {:f})")
      .bind({ a: OLD[0], b: OLD[1], c: OLD[2], d: OLD[3], e: OLD[4], f: OLD[5] })
      .execute();
    const categories = app.findCollectionByNameOrId("categories");
    categories.fields.getByName("color").values = OLD;
    app.save(categories);
  },
);
