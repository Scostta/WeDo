import { describe, expect, it } from "vitest";
import { isEmoji, lastEmoji } from "./group-icons";

describe("group icon (one emoji)", () => {
  it("accepts single emoji, also with skin tones, joins and flags", () => {
    for (const e of ["🏠", "✈️", "👨‍👩‍👧", "👍🏽", "🇪🇸", "❤️", "🏳️‍🌈"]) expect(isEmoji(e), e).toBe(true);
  });

  it("rejects text, numbers, several emoji or nothing", () => {
    for (const e of ["", "a", "12", "🏠🏠", "🏠 ", "Casa"]) expect(isEmoji(e), e).toBe(false);
  });

  it("keeps the last emoji typed", () => {
    expect(lastEmoji("🏠✈️")).toBe("✈️");
    expect(lastEmoji("a🇪🇸")).toBe("🇪🇸");
    expect(lastEmoji("hola")).toBeNull();
    expect(lastEmoji("")).toBeNull();
  });
});
