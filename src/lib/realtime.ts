"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";

type Table = "tasks" | "categories" | "task_steps" | "task_comments" | "notifications";
export type Watch = { table: Table; event?: "*" | "INSERT" | "UPDATE" | "DELETE"; filter?: string };

/**
 * Refetches the server data (router.refresh) when watched rows change.
 * Joins with the user's token, not the anon key, so RLS decides what we get.
 * When the screen comes back (tabs are kept alive), refetches once as well.
 */
export function useRealtimeRefresh(channelName: string, watches: Watch[]) {
  const router = useRouter();
  const subscribedBefore = useRef(false);
  const key = JSON.stringify(watches);

  useEffect(() => {
    const supabase = createClient();
    const list = JSON.parse(key) as Watch[];
    let channel: ReturnType<typeof supabase.channel> | undefined;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 300);
    };

    void (async () => {
      const { data } = await supabase.auth.getSession();
      if (cancelled || !data.session) return;
      await supabase.realtime.setAuth(data.session.access_token);
      if (cancelled) return;
      channel = supabase.channel(channelName);
      for (const w of list) {
        channel.on("postgres_changes", { event: w.event ?? "*", schema: "tareas", table: w.table, filter: w.filter }, refresh);
      }
      channel.subscribe();
    })();

    if (subscribedBefore.current) refresh();
    subscribedBefore.current = true;
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [channelName, key, router]);
}
