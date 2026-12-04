import { describe, expect, it } from "vitest";
import { TABS, isActive } from "@/lib/nav";

describe("isActive", () => {
  it("matches the exact tab path", () => {
    expect(isActive("/tareas", "/tareas")).toBe(true);
  });

  it("matches nested paths of the tab", () => {
    expect(isActive("/grupo/categorias", "/grupo")).toBe(true);
  });

  it("does not match a path that only shares a prefix", () => {
    expect(isActive("/tareas-viejas", "/tareas")).toBe(false);
  });

  it("does not match other tabs", () => {
    expect(isActive("/timeline", "/tareas")).toBe(false);
  });
});

describe("TABS", () => {
  it("has the 4 tabs around the central +, in order", () => {
    expect(TABS.map((t) => t.label)).toEqual(["Tareas", "Timeline", "Resumen", "Grupo"]);
  });
});
