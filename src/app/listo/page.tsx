import type { Metadata } from "next";
import { BrandPage } from "@/components/BrandPage";
import { Ready } from "./Ready";

export const metadata: Metadata = { title: "¡Listo!" };

export default function ListoPage() {
  return (
    <BrandPage>
      <Ready />
    </BrandPage>
  );
}
