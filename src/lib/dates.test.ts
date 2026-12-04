import { describe, expect, it } from "vitest";
import { formatWhen, fromLocalInputs, isOverdue, localDate, toLocalInputs } from "@/lib/dates";

// Thursday 3 December 2026, 12:00 in Madrid (11:00 UTC).
const now = new Date("2026-12-03T11:00:00Z");
// Helper: a Madrid wall-clock time in December (UTC+1).
const madrid = (isoLocal: string) => new Date(`${isoLocal}+01:00`);

describe("formatWhen", () => {
  it.each([
    ["today", madrid("2026-12-03T18:30"), "Hoy 18:30"],
    ["tomorrow", madrid("2026-12-04T09:00"), "Mañana 09:00"],
    ["yesterday", madrid("2026-12-02T20:00"), "Ayer 20:00"],
    ["later this week", madrid("2026-12-05T10:00"), "Sáb 10:00"],
    ["6 days ahead", madrid("2026-12-09T08:00"), "Mié 08:00"],
    ["a week or more ahead", madrid("2026-12-14T10:00"), "Lun 14 10:00"],
    ["a few days ago", madrid("2026-11-28T10:00"), "Sáb 28 10:00"],
    ["over a month ago, same year", new Date("2026-09-15T10:00:00+02:00"), "15 sep 10:00"],
    ["over a month ahead, next year", madrid("2027-02-07T09:00"), "7 feb 2027 09:00"],
  ])("%s", (_, due, expected) => {
    expect(formatWhen(due, false, now)).toBe(expected);
  });

  it("drops the time for all-day tasks", () => {
    expect(formatWhen(madrid("2026-12-04T00:00"), true, now)).toBe("Mañana");
  });

  it("uses Madrid days, not UTC days (00:30 in Madrid is still the previous day in UTC)", () => {
    expect(formatWhen("2026-12-03T23:30:00Z", false, now)).toBe("Mañana 00:30");
  });

  it("handles summer time (UTC+2)", () => {
    const summerNow = new Date("2026-07-01T10:00:00Z");
    expect(formatWhen("2026-07-01T19:00:00Z", false, summerNow)).toBe("Hoy 21:00");
  });

  it("accepts ISO strings from the database", () => {
    expect(formatWhen("2026-12-03T17:30:00+00:00", false, now)).toBe("Hoy 18:30");
  });
});

describe("isOverdue", () => {
  const task = (dueAt: string | null, extra: Partial<{ doneAt: string | null; allDay: boolean }> = {}) => ({
    dueAt,
    doneAt: null,
    allDay: false,
    ...extra,
  });

  it("is overdue when the due time has passed and it isn't done", () => {
    expect(isOverdue(task("2026-12-03T10:59:00Z"), now)).toBe(true);
  });

  it("is not overdue before its due time", () => {
    expect(isOverdue(task("2026-12-03T11:01:00Z"), now)).toBe(false);
  });

  it("is never overdue when done or without date", () => {
    expect(isOverdue(task("2026-12-01T10:00:00Z", { doneAt: "2026-12-01T12:00:00Z" }), now)).toBe(false);
    expect(isOverdue(task(null), now)).toBe(false);
  });

  it("keeps an all-day task on time during its whole day", () => {
    expect(isOverdue(task(madrid("2026-12-03T00:00").toISOString(), { allDay: true }), now)).toBe(false);
    expect(isOverdue(task(madrid("2026-12-02T00:00").toISOString(), { allDay: true }), now)).toBe(true);
  });
});

describe("local date/time inputs", () => {
  it("round-trips a winter time", () => {
    const iso = "2026-12-03T17:30:00.000Z";
    expect(toLocalInputs(iso)).toEqual({ date: "2026-12-03", time: "18:30" });
    expect(fromLocalInputs("2026-12-03", "18:30")).toBe(iso);
  });

  it("round-trips a summer time", () => {
    expect(fromLocalInputs("2027-07-01", "21:00")).toBe("2027-07-01T19:00:00.000Z");
    expect(toLocalInputs("2027-07-01T19:00:00.000Z")).toEqual({ date: "2027-07-01", time: "21:00" });
  });

  it("all-day dates are midnight in Madrid", () => {
    expect(fromLocalInputs("2026-12-05", null)).toBe("2026-12-04T23:00:00.000Z");
  });

  it("«today» and «tomorrow» follow Madrid, not UTC", () => {
    const lateNight = new Date("2026-12-03T23:30:00Z"); // 00:30 on the 4th in Madrid
    expect(localDate(lateNight)).toBe("2026-12-04");
    expect(localDate(lateNight, 1)).toBe("2026-12-05");
  });

  it("formatWhen can separate day and time with « · »", () => {
    expect(formatWhen("2026-12-03T17:30:00Z", false, now, { separator: " · " })).toBe("Hoy · 18:30");
  });
});
