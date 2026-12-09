import { cache } from "react";
import { createClient } from "@/lib/pb/server";
import type { PointEventRecord } from "@/lib/pb/types";
import { balanceOf } from "@/lib/points";

/** My points in a group: the sum of my events (the API only shows me mine). */
export const getBalance = cache(async (groupId: string): Promise<number> => {
  const pb = await createClient();
  const events = await pb.collection("point_events").getFullList<Pick<PointEventRecord, "delta">>({
    filter: pb.filter("group = {:groupId}", { groupId }),
    fields: "delta",
  });
  return balanceOf(events);
});
