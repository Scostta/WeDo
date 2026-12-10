import { cache } from "react";
import { getUser } from "@/lib/auth";
import { createClient } from "@/lib/pb/server";
import type { PointEventRecord } from "@/lib/pb/types";
import { balanceOf } from "@/lib/points";

/** My points in a group: the sum of my events (the group sees everyone's: filter by me). */
export const getBalance = cache(async (groupId: string): Promise<number> => {
  const [pb, user] = await Promise.all([createClient(), getUser()]);
  const events = await pb.collection("point_events").getFullList<Pick<PointEventRecord, "delta">>({
    filter: pb.filter("group = {:groupId} && user = {:user}", { groupId, user: user.id }),
    fields: "delta",
  });
  return balanceOf(events);
});
