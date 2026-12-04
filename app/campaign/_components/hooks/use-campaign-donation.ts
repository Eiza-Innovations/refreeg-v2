import { useState, useMemo } from "react";
import {
  calculateProviderFee,
  calculateServiceFee,
} from "@/lib/payments/fee-breakdown";
import { selectPaymentProvider } from "@/lib/payments/select-provider";

export function useCampaignDonation(initialAmount = 0) {
  const [donation, setDonation] = useState(initialAmount);
  const [tip, setTip] = useState(10);
  const [recurring, setRecurring] = useState<"one_time" | "weekly" | "monthly">(
    "one_time",
  );

  const activeProvider = useMemo(
    () =>
      selectPaymentProvider({
        isRecurringPledge: recurring !== "one_time",
      }).primaryProvider ?? "paystack",
    [recurring],
  );

  const serviceFee = useMemo(
    () => calculateServiceFee(donation, activeProvider),
    [donation, activeProvider],
  );
  const providerFee = useMemo(
    () =>
      donation > 0
        ? calculateProviderFee(donation, activeProvider, tip)
        : 0,
    [donation, tip, activeProvider],
  );
  const totalWithTip = useMemo(
    () => donation + tip + serviceFee + providerFee,
    [donation, tip, serviceFee, providerFee],
  );

  return {
    donation,
    setDonation,
    tip,
    setTip,
    recurring,
    setRecurring,
    serviceFee,
    providerFee,
    totalWithTip,
  };
}
