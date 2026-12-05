import { describe, expect, it } from "vitest";
import { monthlyDay, nextDueAt } from "@/lib/recurrence";

// Thursday 3 December 2026, 12:00 in Madrid.
const now = new Date("2026-12-03T11:00:00Z");

describe("nextDueAt", () => {
  it("daily: same time tomorrow", () => {
    expect(nextDueAt("2026-12-03T20:00:00Z", "daily", now)).toBe("2026-12-04T20:00:00.000Z");
  });

  it("weekly: same time next week", () => {
    expect(nextDueAt("2026-12-03T17:30:00Z", "weekly", now)).toBe("2026-12-10T17:30:00.000Z");
  });

  it("monthly: same day next month", () => {
    expect(nextDueAt("2026-12-03T09:00:00Z", "monthly", now)).toBe("2027-01-03T09:00:00.000Z");
  });

  it("monthly from the 31st clamps to the end of shorter months without drifting", () => {
    const jan31 = "2027-01-31T09:00:00Z"; // 10:00 in Madrid
    const feb = nextDueAt(jan31, "monthly", new Date("2027-01-31T12:00:00Z"));
    expect(feb).toBe("2027-02-28T09:00:00.000Z");
    // Completed in March after the February one was skipped: back to the 31st.
    expect(nextDueAt(jan31, "monthly", new Date("2027-03-01T00:00:00Z"))).toBe("2027-03-31T08:00:00.000Z");
  });

  it("monthly on the 31st keeps going back to the 31st (31 Jan → 28 Feb → 31 Mar → 30 Apr → 31 May)", () => {
    const jan31 = "2027-01-31T09:00:00Z";
    const feb = nextDueAt(jan31, "monthly", new Date("2027-01-31T12:00:00Z"))!;
    expect(feb).toBe("2027-02-28T09:00:00.000Z");
    const day = monthlyDay(feb, jan31);
    expect(day).toBe(31);
    const mar = nextDueAt(feb, "monthly", new Date("2027-02-28T12:00:00Z"), { dayOfMonth: day })!;
    expect(mar).toBe("2027-03-31T08:00:00.000Z");
    const apr = nextDueAt(mar, "monthly", new Date("2027-03-31T12:00:00Z"), { dayOfMonth: monthlyDay(mar, feb) })!;
    expect(apr).toBe("2027-04-30T08:00:00.000Z");
    expect(nextDueAt(apr, "monthly", new Date("2027-04-30T12:00:00Z"), { dayOfMonth: monthlyDay(apr, mar) })).toBe(
      "2027-05-31T08:00:00.000Z",
    );
  });

  it("monthlyDay leaves alone a day that wasn't clamped", () => {
    expect(monthlyDay("2027-02-15T09:00:00Z", "2027-01-15T09:00:00Z")).toBeUndefined();
    expect(monthlyDay("2027-02-28T09:00:00Z", null)).toBeUndefined();
    // A real «every 28th»: Mar 28 after Feb 28 is not clamped.
    expect(monthlyDay("2027-03-28T08:00:00Z", "2027-02-28T09:00:00Z")).toBeUndefined();
  });

  it("keeps the wall-clock time across the change to summer time (March)", () => {
    // Saturday 27 March 2027, 21:00 in Madrid (UTC+1) → Sunday 28 March, 21:00 (UTC+2).
    expect(nextDueAt("2027-03-27T20:00:00Z", "daily", new Date("2027-03-27T21:00:00Z"))).toBe(
      "2027-03-28T19:00:00.000Z",
    );
  });

  it("keeps the wall-clock time across the change to winter time (October)", () => {
    // Saturday 30 October 2027, 09:00 in Madrid (UTC+2) → Sunday 31 October, 09:00 (UTC+1).
    expect(nextDueAt("2027-10-30T07:00:00Z", "daily", new Date("2027-10-30T08:00:00Z"))).toBe(
      "2027-10-31T08:00:00.000Z",
    );
  });

  it("skips missed cycles: the next one is never in the past", () => {
    // Daily at 21:00 Madrid, due on 28 November, completed on 3 December at 12:00.
    expect(nextDueAt("2026-11-28T20:00:00Z", "daily", now)).toBe("2026-12-03T20:00:00.000Z");
    // Weekly, due 4 weeks ago.
    expect(nextDueAt("2026-11-05T09:00:00Z", "weekly", now)).toBe("2026-12-10T09:00:00.000Z");
  });

  it("is strictly after now", () => {
    // Daily at exactly now: today's is not "next", tomorrow's is.
    expect(nextDueAt("2026-12-02T11:00:00Z", "daily", now)).toBe("2026-12-04T11:00:00.000Z");
  });

  it("all-day tasks (midnight in Madrid) stay at midnight", () => {
    // 5 December 00:00 Madrid = 4 December 23:00 UTC.
    expect(nextDueAt("2026-12-04T23:00:00Z", "weekly", now)).toBe("2026-12-11T23:00:00.000Z");
  });

  it("without a due date there is no next date", () => {
    expect(nextDueAt(null, "weekly", now)).toBeNull();
  });
});
