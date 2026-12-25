import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchAppData } from "../services/database";
import { supabase } from "../services/supabase";
import { emptyAppData } from "../services/database";

const APP_DATA_TABLES = [
  "attendance",
  "users",
  "tax",
  "tasks",
  "clients",
  "intern_tasks",
  "activity_logs",
  "tax_services_catalog",
  "calendar_events",
  "daily_reports",
];

let appDataChannel = null;
let appDataSubscribers = 0;
let appDataChannelSeq = 0;

export function useAppData() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const client = supabase;
    if (!client) return;

    appDataSubscribers += 1;

    if (!appDataChannel) {
      let channel = client.channel(`public-realtime-${++appDataChannelSeq}`);
      for (const table of APP_DATA_TABLES) {
        channel = channel.on(
          "postgres_changes",
          { event: "*", schema: "public", table },
          () => {
            void queryClient.invalidateQueries({ queryKey: ["umara-dashboard"] });
          },
        );
      }
      appDataChannel = channel.subscribe();
    }

    return () => {
      appDataSubscribers = Math.max(0, appDataSubscribers - 1);
      if (appDataSubscribers === 0 && appDataChannel) {
        const ch = appDataChannel;
        appDataChannel = null;
        void client.removeChannel(ch);
      }
    };
  }, [queryClient]);

  const { data, isLoading, error } = useQuery({
    queryKey: ["umara-dashboard"],
    queryFn: fetchAppData,
    staleTime: 5_000,
    refetchOnWindowFocus: true,
    retry: 3,
  });

  const hasEmptyData =
    data &&
    Object.values(data).every((arr) => Array.isArray(arr) && arr.length === 0);
  const safeData = !data || hasEmptyData ? emptyAppData : data;

  return { data: safeData, isLoading, error };
}
