import { describe, expect, it } from "vitest";
import { safeNextPath } from "@/lib/redirect";

describe("safeNextPath", () => {
  it("keeps relative paths with query", () => {
    expect(safeNextPath("/empezar?codigo=CASA-4KQ7")).toBe("/empezar?codigo=CASA-4KQ7");
  });

  it.each([
    ["absolute URL", "https://evil.test"],
    ["protocol-relative URL", "//evil.test"],
    ["backslash trick", "/\\evil.test"],
    ["tab trick", "/\t/evil.test"],
    ["newline trick", "/\n/evil.test"],
    ["empty", ""],
    ["not a string", null],
  ])("falls back on %s", (_, value) => {
    expect(safeNextPath(value)).toBe("/tareas");
  });
});
