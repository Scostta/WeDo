import { describe, expect, it } from "vitest";
import { centerSquare } from "./photo";

describe("the square a profile photo keeps", () => {
  it("the middle of a landscape or portrait photo, all of a square one", () => {
    expect(centerSquare(4032, 3024)).toEqual({ x: 504, y: 0, side: 3024 });
    expect(centerSquare(3024, 4032)).toEqual({ x: 0, y: 504, side: 3024 });
    expect(centerSquare(512, 512)).toEqual({ x: 0, y: 0, side: 512 });
  });

  it("whole pixels for odd sizes", () => {
    expect(centerSquare(101, 50)).toEqual({ x: 26, y: 0, side: 50 });
  });
});
