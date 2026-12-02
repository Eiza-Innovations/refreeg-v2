import { useState, useMemo } from "react";
import {
  calculateProviderFee,
  calculateServiceFee,
} from "@/lib/payments/fee-breakdown";

export function useCampaignDonation(initialAmount = 0) {
  const [donation, setDonation] = useState(initialAmount);
  const [tip, setTip] = useState(10);
  const [recurring, setRecurring] = useState<"one_time" | "weekly" | "monthly">(
    "one_time",
  );

  const serviceFee = useMemo(
    () => calculateServiceFee(donation, "paystack"),
    [donation],
  );
  const providerFee = useMemo(
    () => (donation > 0 ? calculateProviderFee(donation, "paystack", tip) : 0),
    [donation, tip],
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
