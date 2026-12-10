import { describe, expect, it } from "vitest";
import { groupWeeklyAverage, nearestReward, priceEquivalence, progress, rewardMeta, weekPoints, weekPointsByPerson } from "./rewards";

describe("progress towards a reward", () => {
  it("«Te faltan N» until there are enough points", () => {
    expect(progress(12, 15)).toEqual({ ratio: 0.8, missing: 3, canRedeem: false, label: "Te faltan 3" });
    expect(progress(15, 15)).toMatchObject({ ratio: 1, canRedeem: true, label: "Ya lo puedes canjear" });
    expect(progress(40, 15)).toMatchObject({ ratio: 1, missing: 0 });
    expect(progress(-5, 10)).toMatchObject({ ratio: 0, missing: 15 });
  });
});

describe("the nearest reward", () => {
  const rewards = [
    { id: "a", cost: 5, onlyFor: null },
    { id: "b", cost: 15, onlyFor: null },
    { id: "c", cost: 10, onlyFor: "other" },
    { id: "d", cost: 30, onlyFor: "me" },
  ];

  it("is the cheapest one I can't afford yet, for everyone or for me", () => {
    expect(nearestReward(rewards, 12, "me")?.id).toBe("b");
    expect(nearestReward(rewards, 2, "me")?.id).toBe("a");
    expect(nearestReward(rewards, 20, "me")?.id).toBe("d");
    expect(nearestReward(rewards, 50, "me")).toBeNull();
    expect(nearestReward([], 0, "me")).toBeNull();
  });
});

describe("points of the week", () => {
  // Week of Monday 30 November 2026 in Madrid (UTC+1).
  const monday = "2026-11-30";
  it("counts only task points inside the week", () => {
    const events = [
      { delta: 3, reason: "task_done", created: "2026-11-29T23:30:00.000Z" }, // Monday 00:30 in Madrid
      { delta: 5, reason: "task_done", created: "2026-12-03T10:00:00.000Z" },
      { delta: -5, reason: "task_undone", created: "2026-12-03T11:00:00.000Z" },
      { delta: 1, reason: "task_done", created: "2026-12-06T22:59:00.000Z" }, // Sunday 23:59
      { delta: 1, reason: "task_done", created: "2026-12-06T23:00:00.000Z" }, // next Monday
      { delta: 1, reason: "task_done", created: "2026-11-29T22:59:00.000Z" }, // previous Sunday
      { delta: -10, reason: "redeem", created: "2026-12-02T10:00:00.000Z" },
      { delta: 20, reason: "adjust", created: "2026-12-02T10:00:00.000Z" },
    ];
    expect(weekPoints(events, monday)).toBe(4);
  });

  it("never below 0 (undoing this week a task done the week before)", () => {
    const events = [
      { delta: 3, reason: "task_done", created: "2026-11-29T20:00:00.000Z" }, // previous Sunday
      { delta: -3, reason: "task_undone", created: "2026-11-30T09:00:00.000Z" },
    ];
    expect(weekPoints(events, monday)).toBe(0);
    expect(weekPoints(events, "2026-11-23")).toBe(3);
  });

  it("per person: changing weeks, undone tasks, redeems that don't count", () => {
    const events = [
      { user: "ana", delta: 3, reason: "task_done", created: "2026-12-01T10:00:00.000Z" },
      { user: "ana", delta: 1, reason: "task_done", created: "2026-12-06T22:59:00.000Z" }, // Sunday 23:59
      { user: "ana", delta: -15, reason: "redeem", created: "2026-12-02T10:00:00.000Z" },
      { user: "bea", delta: 5, reason: "task_done", created: "2026-12-02T10:00:00.000Z" },
      { user: "bea", delta: -5, reason: "task_undone", created: "2026-12-02T11:00:00.000Z" },
      { user: "bea", delta: 15, reason: "redeem_cancel", created: "2026-12-03T10:00:00.000Z" },
      { user: "carlos", delta: 1, reason: "task_done", created: "2026-12-06T23:00:00.000Z" }, // next Monday
      { user: "dani", delta: -3, reason: "task_undone", created: "2026-12-01T10:00:00.000Z" },
    ];
    expect(Object.fromEntries(weekPointsByPerson(events, monday))).toEqual({ ana: 4, bea: 0, carlos: 0, dani: 0 });
    expect(weekPointsByPerson(events, "2026-12-07").get("carlos")).toBe(1);
  });
});

describe("what a price means", () => {
  it("in big tasks and weeks at the group's pace", () => {
    expect(priceEquivalence(15, 15)).toBe("≈ 5 tareas grandes · una semana al ritmo del grupo (15 puntos/semana de media)");
    expect(priceEquivalence(30, 15)).toBe("≈ 10 tareas grandes · unas 2 semanas al ritmo del grupo (15 puntos/semana de media)");
    expect(priceEquivalence(5, 1)).toBe("≈ 2 tareas grandes · unas 5 semanas al ritmo del grupo (1 punto/semana de media)");
  });

  it("without data yet, only the tasks", () => {
    expect(priceEquivalence(10, null)).toBe("≈ 3 tareas grandes");
    expect(priceEquivalence(5, 0)).toBe("≈ 2 tareas grandes");
  });

  it("the group's pace: per person and week over 4 weeks", () => {
    expect(groupWeeklyAverage(240, 4)).toBe(15);
    expect(groupWeeklyAverage(0, 4)).toBeNull();
    expect(groupWeeklyAverage(30, 0)).toBeNull();
  });
});

describe("a reward's line", () => {
  it("for whom and how often", () => {
    const name = () => "Lucía";
    expect(rewardMeta({ onlyFor: null, repeatable: true }, name)).toBe("Para todos · se puede repetir");
    expect(rewardMeta({ onlyFor: "l", repeatable: false }, name)).toBe("Solo para Lucía · de una vez");
  });
});
