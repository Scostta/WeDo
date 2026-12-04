import type { Metadata } from "next";
import { Header } from "@/components/Header";
import { SegmentedControl } from "@/components/SegmentedControl";

export const metadata: Metadata = { title: "Grupo" };

export default function GrupoPage() {
  return (
    <Header title="Grupo">
      <SegmentedControl
        label="Sección"
        options={[
          { value: "members", label: "Miembros" },
          { value: "categories", label: "Categorías" },
        ]}
        defaultValue="members"
      />
    </Header>
  );
}
