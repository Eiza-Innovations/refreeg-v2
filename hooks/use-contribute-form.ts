"use client";

import { useCallback, useState } from "react";

import {
  initialAmountState,
  type ContributeFormState,
  type PaymentProvider,
} from "@/lib/wishlist/contribute-helpers";

export interface ContributeViewer {
  id: string;
  name: string;
  email: string;
  defaultAnonymous?: boolean;
}

export function useContributeForm(
  initialAmount: number | undefined,
  viewer: ContributeViewer | null,
) {
  const [form, setForm] = useState<ContributeFormState>(() => ({
    ...initialAmountState(initialAmount),
    provider: "paystack" as PaymentProvider,
    name: "",
    email: "",
    message: "",
    isAnonymous: Boolean(viewer?.defaultAnonymous),
  }));

  const setField = useCallback(
    <K extends keyof ContributeFormState>(
      key: K,
      value: ContributeFormState[K],
    ) => setForm((current) => ({ ...current, [key]: value })),
    [],
  );

  return { form, setForm, setField };
}

export type UseContributeForm = ReturnType<typeof useContributeForm>;
