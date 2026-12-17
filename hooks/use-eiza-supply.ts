"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  approveEizaSupplyChange,
  getEizaSupply,
  rejectEizaSupplyChange,
  requestEizaSupplyChange,
  sendEizaSupplyCode,
} from "@/actions/admin/eiza-supply-actions";
import type { EizaActionResult } from "@/types/eiza-supply-types";

const EIZA_SUPPLY_KEY = ["eiza-supply"];

export function useEizaSupply() {
  const query = useQuery({
    queryKey: EIZA_SUPPLY_KEY,
    queryFn: getEizaSupply,
  });
  const result = query.data;
  const snapshot = result?.success ? result.data : null;

  return {
    snapshot,
    // Requests waiting on the viewer show as a banner above the cards.
    awaitingViewer:
      snapshot?.changes.filter(
        (change) =>
          change.status === "pending" &&
          change.approverId === snapshot.viewerId,
      ) ?? [],
    error: (result && !result.success && result.error) || query.error?.message,
    isLoading: query.isLoading,
  };
}

/** A supply mutation that refreshes the supply once the server accepts it. */
function useSupplyMutation<T>(
  mutationFn: (input: T) => Promise<EizaActionResult>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (result) => {
      if (result.success) {
        queryClient.invalidateQueries({ queryKey: EIZA_SUPPLY_KEY });
      }
    },
  });
}

export const useRequestEizaSupply = () =>
  useSupplyMutation(requestEizaSupplyChange);
export const useApproveEizaSupply = () =>
  useSupplyMutation(approveEizaSupplyChange);
export const useRejectEizaSupply = () =>
  useSupplyMutation(rejectEizaSupplyChange);

export const useSendEizaSupplyCode = () =>
  useMutation({ mutationFn: sendEizaSupplyCode });
