"use client";

import { DayView } from "./DayView";
import { useTimeline } from "./TimelineProvider";
import { WeekView } from "./WeekView";

export function TimelineBody() {
  const { view } = useTimeline();
  return view === "day" ? <DayView /> : <WeekView />;
}
