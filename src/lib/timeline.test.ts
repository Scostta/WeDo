import { describe, expect, it } from "vitest";
import { moveToDay } from "@/lib/dates";
import { dayItems, dayLabel, isDay, localDay, weekDays, weekLabel, weekRange, weekStart } from "@/lib/timeline";

describe("weeks", () => {
  it("starts on Monday", () => {
    expect(weekStart("2026-12-03")).toBe("2026-11-30"); // Thursday
    expect(weekStart("2026-11-30")).toBe("2026-11-30"); // Monday itself
    expect(weekStart("2026-12-06")).toBe("2026-11-30"); // Sunday belongs to the same week
  });

  it("crosses months and years", () => {
    expect(weekStart("2027-01-01")).toBe("2026-12-28");
    expect(weekDays("2026-12-28")).toEqual([
      "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03",
    ]);
  });

  it("is a Madrid range, even across summer time", () => {
    expect(weekRange("2026-11-30")).toEqual({ from: "2026-11-29T23:00:00.000Z", to: "2026-12-06T23:00:00.000Z" });
    // Week of 22 March 2027: the clock moves forward on Sunday 28 March.
    expect(weekRange("2027-03-22")).toEqual({ from: "2027-03-21T23:00:00.000Z", to: "2027-03-28T22:00:00.000Z" });
  });

  it("labels", () => {
    expect(dayLabel("2026-12-03", "2026-12-03")).toBe("Jueves 3 · Hoy");
    expect(dayLabel("2026-12-05", "2026-12-03")).toBe("Sábado 5");
    expect(weekLabel("2026-11-30")).toBe("30 nov – 6 dic");
    expect(weekLabel("2026-12-28")).toBe("28 dic – 3 ene");
  });

  it("validates day strings from the URL", () => {
    expect(isDay("2026-11-30")).toBe(true);
    expect(isDay("2026-02-30")).toBe(false);
    expect(isDay("mañana")).toBe(false);
    expect(isDay(undefined)).toBe(false);
  });

  it("local day of a timestamp follows Madrid", () => {
    expect(localDay("2026-12-03T23:30:00Z")).toBe("2026-12-04");
  });
});

describe("dayItems", () => {
  const t = (title: string, dueAt: string, allDay = false) => ({ title, dueAt, allDay });
  const now = new Date("2026-12-03T11:41:00Z"); // 12:41 in Madrid

  it("puts all-day tasks first, then by time", () => {
    const items = dayItems([t("Tarde", "2026-12-03T17:30:00Z"), t("Todo el día", "2026-12-02T23:00:00Z", true), t("Mañana", "2026-12-03T09:00:00Z")], null);
    expect(items.map((i) => (i.kind === "task" ? i.task.title : "AHORA"))).toEqual(["Todo el día", "Mañana", "Tarde"]);
  });

  it("places «now» between past and upcoming tasks", () => {
    const items = dayItems([t("10:00", "2026-12-03T09:00:00Z"), t("18:30", "2026-12-03T17:30:00Z"), t("12:00", "2026-12-03T11:00:00Z")], now);
    expect(items.map((i) => (i.kind === "task" ? i.task.title : "AHORA"))).toEqual(["10:00", "12:00", "AHORA", "18:30"]);
  });

  it("«now» goes after all-day tasks and at the end if everything is past", () => {
    const items = dayItems([t("Todo el día", "2026-12-02T23:00:00Z", true), t("10:00", "2026-12-03T09:00:00Z")], now);
    expect(items.map((i) => (i.kind === "task" ? i.task.title : "AHORA"))).toEqual(["Todo el día", "10:00", "AHORA"]);
  });

  it("«now» comes first when everything is ahead, and alone on an empty day", () => {
    expect(dayItems([t("21:00", "2026-12-03T20:00:00Z")], now).map((i) => i.kind)).toEqual(["now", "task"]);
    expect(dayItems([], now)).toEqual([{ kind: "now" }]);
  });
});

describe("moveToDay", () => {
  it("keeps the local time", () => {
    expect(moveToDay("2026-12-04T08:00:00Z", false, "2026-12-03")).toBe("2026-12-03T08:00:00.000Z");
  });

  it("keeps 21:00 when moving across the change to summer time", () => {
    // 27 March 2027 21:00 (UTC+1) → 2 April 2027 21:00 (UTC+2)
    expect(moveToDay("2027-03-27T20:00:00Z", false, "2027-04-02")).toBe("2027-04-02T19:00:00.000Z");
  });

  it("all-day tasks stay at midnight", () => {
    expect(moveToDay("2026-12-04T23:00:00Z", true, "2026-12-08")).toBe("2026-12-07T23:00:00.000Z");
  });
});
