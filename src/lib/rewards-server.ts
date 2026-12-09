import { cache } from "react";
import { getUser } from "@/lib/auth";
import type { CategoryColor } from "@/lib/colors";
import { localDate } from "@/lib/dates";
import { getActiveGroup, getMembers } from "@/lib/groups";
import { createClient, createServiceClient } from "@/lib/pb/server";
import type { PointEventRecord, RedemptionRecord, RewardRecord } from "@/lib/pb/types";
import { balanceOf } from "@/lib/points";
import { groupWeeklyAverage, isForMe, nearestReward, weekPoints, type Reward } from "@/lib/rewards";
import { weekStart } from "@/lib/timeline";

export type PendingRedemption = { id: string; title: string; cost: number; userId: string; createdAt: string };

export type RewardsData = {
  me: string;
  isAdmin: boolean;
  /** Points only after someone else confirms the task. */
  confirmPoints: boolean;
  balance: number;
  /** Earned from tasks this week (Monday to Sunday, Madrid). */
  weekPoints: number;
  /** Points per person and week in the group, or null without data. Only the average, never anyone's points. */
  groupWeekly: number | null;
  rewards: Reward[];
  pending: PendingRedemption[];
};

const DAY = 24 * 60 * 60 * 1000;

export function toReward(r: RewardRecord): Reward {
  return {
    id: r.id,
    title: r.title,
    cost: r.cost,
    onlyFor: r.only_for || null,
    repeatable: r.repeatable,
    color: r.color as CategoryColor,
    createdBy: r.created_by,
  };
}

/**
 * The group's pace for «unas 2 semanas al ritmo del grupo»: everyone's task
 * points of the last 4 weeks, read by the service account because each
 * person can only read their own. Only the average leaves the server.
 */
async function groupPace(groupId: string, people: number): Promise<number | null> {
  const service = createServiceClient();
  const events = await service.collection("point_events").getFullList<Pick<PointEventRecord, "delta">>({
    filter: service.filter('group = {:group} && (reason = "task_done" || reason = "task_undone") && created >= {:since}', {
      group: groupId,
      since: new Date(Date.now() - 28 * DAY),
    }),
    fields: "delta",
  });
  return groupWeeklyAverage(balanceOf(events), people);
}

export type PointsSummary = {
  /** Mine, from tasks, in the week shown. */
  weekPoints: number;
  /** The reward to aim for (current week only), or null. */
  nearest: { title: string; missing: number } | null;
  /** Something I could redeem right now (current week only). */
  canRedeem: boolean;
};

/** Resumen › my points card: only my own points, never anyone else's. */
export async function getPointsSummary(groupId: string, monday: string, isCurrentWeek: boolean): Promise<PointsSummary> {
  const [user, pb] = await Promise.all([getUser(), createClient()]);
  const inGroup = pb.filter("group = {:group}", { group: groupId });
  const [mine, rewards] = await Promise.all([
    pb.collection("point_events").getFullList<Pick<PointEventRecord, "delta" | "reason" | "created">>({
      filter: inGroup,
      fields: "delta,reason,created",
    }),
    isCurrentWeek
      ? pb.collection("rewards").getFullList<RewardRecord>({ filter: `${inGroup} && archived = false` })
      : Promise.resolve([]),
  ]);
  const balance = balanceOf(mine);
  const forMe = rewards.map(toReward).filter((r) => isForMe(r, user.id));
  const nearest = nearestReward(forMe, balance, user.id);
  return {
    weekPoints: weekPoints(mine, monday),
    nearest: nearest ? { title: nearest.title, missing: nearest.cost - balance } : null,
    canRedeem: forMe.some((r) => r.cost <= balance),
  };
}

/** Everything Grupo › Premios shows, for one of my groups. */
export const getRewardsData = cache(async (groupId: string): Promise<RewardsData> => {
  const [user, { active }, pb] = await Promise.all([getUser(), getActiveGroup(groupId), createClient()]);
  const inGroup = pb.filter("group = {:group}", { group: active.id });
  const [rewards, pending, mine, members] = await Promise.all([
    pb.collection("rewards").getFullList<RewardRecord>({ filter: `${inGroup} && archived = false`, sort: "cost,created" }),
    pb
      .collection("reward_redemptions")
      .getFullList<RedemptionRecord>({ filter: `${inGroup} && status = "pending"`, sort: "created" }),
    // Only mine: the API doesn't show anyone else's.
    pb.collection("point_events").getFullList<Pick<PointEventRecord, "delta" | "reason" | "created">>({
      filter: inGroup,
      fields: "delta,reason,created",
    }),
    getMembers(active.id),
  ]);

  return {
    me: user.id,
    isAdmin: active.role === "admin",
    confirmPoints: active.confirmPoints,
    balance: balanceOf(mine),
    weekPoints: weekPoints(mine, weekStart(localDate(new Date()))),
    groupWeekly: await groupPace(active.id, members.filter((m) => m.joined).length),
    rewards: rewards.map(toReward),
    pending: pending.map((r) => ({ id: r.id, title: r.title, cost: r.cost, userId: r.user, createdAt: r.created })),
  };
});
