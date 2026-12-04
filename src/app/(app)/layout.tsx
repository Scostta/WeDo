import { AppRuntime } from "@/components/AppRuntime";
import { BottomNav } from "@/components/BottomNav";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      {/* Each tab renders its <header> (banner) and then its <main>. */}
      <div className="mx-auto min-h-dvh max-w-md pb-[calc(5rem+env(safe-area-inset-bottom))]">{children}</div>
      <BottomNav />
      <AppRuntime />
    </>
  );
}
