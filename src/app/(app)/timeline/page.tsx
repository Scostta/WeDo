import type { Metadata } from "next";
import { Header } from "@/components/Header";
import { SegmentedControl } from "@/components/SegmentedControl";

export const metadata: Metadata = { title: "Timeline" };

export default function TimelinePage() {
  return (
    <Header title="Timeline">
      <SegmentedControl
        label="Vista"
        options={[
          { value: "day", label: "Día" },
          { value: "week", label: "Semana" },
        ]}
        defaultValue="day"
      />
    </Header>
  );
}
