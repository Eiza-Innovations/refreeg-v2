"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  approveEizaSupplyChange,
  getEizaSupply,
  rejectEizaSupplyChange,
  requestEizaSupplyChange,
  sendEizaSupplyCode,
} from "@/actions/admin/eiza-supply-actions";
import { deriveShortDisplayName } from "@/lib/users/display-name";
import type {
  EizaActionResult,
  EizaSupplyResult,
  EizaSupplySnapshot,
  EizaSupplyUser,
} from "@/types/eiza-supply-types";

const EIZA_SUPPLY_KEY = ["eiza-supply"];

const shortName = (user: EizaSupplyUser) =>
  deriveShortDisplayName(user.fullName, "Admin");

function toSnapshot(result: EizaSupplyResult) {
  if (!result.success) return { snapshot: null, error: result.error };
  const { changes, approvers, ...rest } = result.data;
  const snapshot: EizaSupplySnapshot = {
    ...rest,
    changes: changes.map((change) => ({
      ...change,
      requestedBy: shortName(change.requestedBy),
      approver: shortName(change.approver),
      createdAt: change.createdAt.toISOString(),
    })),
    approvers: approvers.map((approver) => ({
      id: approver.id,
      name: approver.fullName || approver.email || "Admin",
    })),
  };
  return { snapshot, error: undefined };
}

export function useEizaSupply() {
  const query = useQuery({
    queryKey: EIZA_SUPPLY_KEY,
    queryFn: getEizaSupply,
    select: toSnapshot,
  });
  const snapshot = query.data?.snapshot ?? null;

  return {
    snapshot,
    // Requests waiting on the viewer show as a banner above the cards.
    awaitingViewer:
      snapshot?.changes.filter(
        (change) =>
          change.status === "pending" &&
          change.approverId === snapshot.viewerId,
      ) ?? [],
    error: query.data?.error ?? query.error?.message,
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
