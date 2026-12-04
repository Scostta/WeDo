import { describe, expect, it } from "vitest";
import { fromPbDate, fromPbMinutes, toPbDate, toPbMinutes } from "./convert";

describe("PocketBase conversions", () => {
  it("reads PocketBase dates as ISO and empty as null", () => {
    expect(fromPbDate("2026-12-04 10:00:00.000Z")).toBe("2026-12-04T10:00:00.000Z");
    expect(fromPbDate("")).toBeNull();
    expect(fromPbDate(undefined)).toBeNull();
  });

  it("writes ISO dates normalised to UTC and null as empty", () => {
    expect(toPbDate("2026-12-04T11:00:00+01:00")).toBe("2026-12-04T10:00:00.000Z");
    expect(toPbDate(null)).toBe("");
  });

  it("maps «no reminder» to -1 and back, keeping 0 («when it's due»)", () => {
    expect(toPbMinutes(null)).toBe(-1);
    expect(toPbMinutes(0)).toBe(0);
    expect(fromPbMinutes(-1)).toBeNull();
    expect(fromPbMinutes(0)).toBe(0);
    expect(fromPbMinutes(30)).toBe(30);
  });
});
