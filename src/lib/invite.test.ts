import { describe, expect, it } from "vitest";
import { newInviteCode, normalizeInviteCode } from "./invite";

describe("invite codes", () => {
  it("look like XXXX-XXXX without ambiguous characters", () => {
    for (let i = 0; i < 50; i++) expect(newInviteCode()).toMatch(/^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
  });

  it("accept what people type", () => {
    expect(normalizeInviteCode("casa 4kq7")).toBe("CASA-4KQ7");
    expect(normalizeInviteCode("CASA4KQ7")).toBe("CASA-4KQ7");
    expect(normalizeInviteCode("CASA-4KQ")).toBeNull();
  });
});
