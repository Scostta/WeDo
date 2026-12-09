import { Suspense } from "react";
import { AppRuntime } from "@/components/AppRuntime";
import { BottomNav } from "@/components/BottomNav";
import { GroupHistory } from "@/components/GroupHistory";

/** A group's screens (/<group>/tareas…): the 4 tabs and the bottom bar. Each page checks I belong to the group. */
export default function GroupLayout({ children }: LayoutProps<"/[grupo]">) {
  return (
    <>
      {/* Each tab renders its <header> (banner) and then its <main>. */}
      <div className="mx-auto min-h-dvh max-w-md pb-[calc(5rem+env(safe-area-inset-bottom))]">{children}</div>
      {/* The bar reads the group from the URL, known only at request time. */}
      <Suspense
        fallback={
          <div
            aria-hidden
            className="fixed inset-x-0 bottom-0 z-20 h-[calc(4.75rem+max(env(safe-area-inset-bottom),12px))] border-t border-border bg-surface"
          />
        }
      >
        <BottomNav />
        <GroupHistory />
      </Suspense>
      <AppRuntime />
    </>
  );
}
