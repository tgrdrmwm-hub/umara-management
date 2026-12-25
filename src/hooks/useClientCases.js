import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  fetchClientCases,
  createClientCase,
  updateClientCase,
  deleteClientCase,
} from "../services/clientCases";
import { supabase } from "../services/supabase";
import { useEffect } from "react";

const QUERY_KEY = ["client-cases"];

let clientCasesChannel = null;
let clientCasesSubscribers = 0;
let clientCasesChannelSeq = 0;

export function useClientCases() {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!supabase) return;

    clientCasesSubscribers += 1;

    if (!clientCasesChannel) {
      try {
        clientCasesChannel = supabase
          .channel(`public-client-cases-${++clientCasesChannelSeq}`)
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "client_cases" },
            () => {
              void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
            },
          )
          .subscribe();
      } catch (err) {
        console.warn("Failed to subscribe to client_cases realtime channel:", err);
      }
    }

    return () => {
      clientCasesSubscribers = Math.max(0, clientCasesSubscribers - 1);
      if (clientCasesSubscribers === 0 && clientCasesChannel) {
        const ch = clientCasesChannel;
        clientCasesChannel = null;
        void supabase.removeChannel(ch);
      }
    };
  }, [queryClient]);

  const query = useQuery({
    queryKey: QUERY_KEY,
    queryFn: fetchClientCases,
    staleTime: 5_000,
  });

  const createMutation = useMutation({
    mutationFn: createClientCase,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, updates }) => updateClientCase(id, updates),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => deleteClientCase(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
  });

  return {
    cases: query.data ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
    createCase: createMutation.mutateAsync,
    isCreating: createMutation.isPending,
    updateCase: updateMutation.mutateAsync,
    isUpdating: updateMutation.isPending,
    deleteCase: deleteMutation.mutateAsync,
    isDeleting: deleteMutation.isPending,
  };
}

