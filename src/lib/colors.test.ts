import { describe, expect, it } from "vitest";
import { CATEGORY_COLORS, groupColor } from "@/lib/colors";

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
