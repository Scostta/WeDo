"use client";

import { useEffect } from "react";
import { landedInGroup, putGroupsBehind } from "@/lib/history";

/** Inside a group: makes sure «back» leads to the list of groups (see lib/history). */
export function GroupHistory() {
  useEffect(() => {
    if (landedInGroup()) putGroupsBehind();
  }, []);
  return null;
}
