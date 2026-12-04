"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { realtimeToken } from "@/app/actions/realtime";
import { createBrowserClient } from "@/lib/pb/client";

type Collection = "tasks" | "categories" | "task_steps" | "task_comments" | "notifications";
/** A PocketBase collection and, optionally, a filter such as `group = "…"` (creates, updates and deletes). */
export type Watch = { collection: Collection; filter?: string };

/**
 * Refetches the server data (router.refresh) when watched records change.
 * Connects with the person's own token, so PocketBase's API rules decide what
 * we're told about. When the screen comes back (tabs are kept alive), refetches once as well.
 */
export function useRealtimeRefresh(channelName: string, watches: Watch[]) {
  const router = useRouter();
  const subscribedBefore = useRef(false);
  const key = JSON.stringify(watches);

  useEffect(() => {
    const list = JSON.parse(key) as Watch[];
    const unsubscribe: (() => Promise<void>)[] = [];
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 300);
    };

    void (async () => {
      const token = await realtimeToken().catch(() => null);
      if (cancelled || !token) return;
      const pb = createBrowserClient();
      if (pb.authStore.token !== token) pb.authStore.save(token, null);
      for (const w of list) {
        const off = await pb
          .collection(w.collection)
          .subscribe("*", refresh, w.filter ? { filter: w.filter } : undefined)
          .catch(() => null);
        if (!off) continue;
        if (cancelled) {
          void off();
          return;
        }
        unsubscribe.push(off);
      }
    })();

    if (subscribedBefore.current) refresh();
    subscribedBefore.current = true;
    return () => {
      cancelled = true;
      clearTimeout(timer);
      for (const off of unsubscribe) void off().catch(() => {});
    };
  }, [channelName, key, router]);
}
