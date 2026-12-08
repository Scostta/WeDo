import { describe, expect, it } from "vitest";
import { CATEGORY_COLORS, groupColor, pickCategoryColor } from "@/lib/colors";

describe("pickCategoryColor", () => {
  it("never repeats a color while there are unused ones", () => {
    const used = [...CATEGORY_COLORS].filter((c) => c !== "sand");
    expect(pickCategoryColor(used, () => 0)).toBe("sand");
    expect(pickCategoryColor(used, () => 0.999)).toBe("sand");
  });

  it("is random among the free ones", () => {
    expect(pickCategoryColor([], () => 0)).toBe(CATEGORY_COLORS[0]);
    expect(pickCategoryColor([], () => 0.999)).toBe(CATEGORY_COLORS.at(-1));
  });

  it("with every color used, picks among the least used", () => {
    const used = [...CATEGORY_COLORS, ...CATEGORY_COLORS.filter((c) => c !== "teal")];
    expect(pickCategoryColor(used, () => 0.5)).toBe("teal");
  });
});

describe("groupColor", () => {
  it("is stable for the same group", () => {
    const id = "b0000000-0000-4000-8000-000000000001";
    expect(groupColor(id)).toBe(groupColor(id));
  });

  it("always returns a category color", () => {
    for (const id of ["a", "b", "c", "d", "e", "f", "g"]) {
      expect(CATEGORY_COLORS).toContain(groupColor(id));
    }
  });
});
