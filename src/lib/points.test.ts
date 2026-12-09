import { describe, expect, it } from "vitest";
import { balanceOf, completedToast, isPoints, pointsLabel } from "./points";

describe("points", () => {
  it("only 1, 3 or 5", () => {
    expect([1, 3, 5].every(isPoints)).toBe(true);
    expect([0, 2, 4, 6, "3", null].some(isPoints)).toBe(false);
  });

  it("labels", () => {
    expect(pointsLabel(1)).toBe("1 punto");
    expect(pointsLabel(5)).toBe("5 puntos");
  });

  it("a balance is the sum of the events", () => {
    expect(balanceOf([])).toBe(0);
    expect(balanceOf([{ delta: 3 }, { delta: 5 }, { delta: -3 }, { delta: -10 }])).toBe(-5);
  });

  it("the toast says whose points they are", () => {
    expect(completedToast(3, "me", "me", "Patricia")).toBe("+3 para ti");
    expect(completedToast(1, "p", "me", "Patricia")).toBe("+1 para Patricia");
  });
});

describe("points to confirm", () => {
  it("the toast says they wait for someone", () => {
    expect(completedToast(3, "p", "me", "Patricia", true)).toBe("+3 para Patricia cuando alguien lo confirme");
    expect(completedToast(1, "me", "me", "Patricia", true)).toBe("+1 para ti cuando alguien lo confirme");
  });
});
