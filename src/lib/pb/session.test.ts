import { describe, expect, it } from "vitest";
import { isLive, tokenPayload } from "./session";

const token = (claims: object) =>
  `x.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.sig`;

describe("session token claims", () => {
  it("reads an auth token's id and expiry", () => {
    const payload = tokenPayload(token({ id: "abc", exp: 2_000_000_000, type: "auth", collectionId: "u" }));
    expect(payload?.id).toBe("abc");
    expect(isLive(payload, 1_000_000_000_000)).toBe(true);
    expect(isLive(payload, 2_000_000_001_000)).toBe(false);
  });

  it("rejects garbage and non-auth tokens", () => {
    expect(tokenPayload(undefined)).toBeNull();
    expect(tokenPayload("nope")).toBeNull();
    expect(tokenPayload(token({ id: "abc", exp: 1, type: "file" }))).toBeNull();
  });
});
