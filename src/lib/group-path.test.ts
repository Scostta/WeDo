import { describe, expect, it } from "vitest";
import { groupInPath, groupPath } from "./group-path";
import { notificationHref } from "./notifications";

describe("group paths", () => {
  it("builds and reads /<group>/…", () => {
    expect(groupPath("abcdefghijklmno", "/tareas?tarea=x")).toBe("/abcdefghijklmno/tareas?tarea=x");
    expect(groupInPath("/abcdefghijklmno/timeline")).toBe("abcdefghijklmno");
    expect(groupInPath("/abcdefghijklmno")).toBe("abcdefghijklmno");
    expect(groupInPath("/grupos")).toBeNull();
    expect(groupInPath("/bienvenida/x")).toBeNull();
    expect(groupInPath("/abcdefghijklmnop/tareas")).toBeNull();
  });

  it("notifications open the task in its group", () => {
    expect(notificationHref({ groupId: "g", taskId: "t" })).toBe("/g/tareas?tarea=t");
    expect(notificationHref({ groupId: "g", taskId: null })).toBe("/g/tareas");
    expect(notificationHref({ groupId: null, taskId: "t" })).toBe("/");
  });
});
