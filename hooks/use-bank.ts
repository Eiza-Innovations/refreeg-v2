import { useState, useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/hooks/use-toast";
import { useValidator } from "@/hooks/use-validator";
import { updateBankDetails } from "@/actions/users/profile-actions";
import { isForeignPayoutCountry } from "@/lib/payments/payout-country";
import { bankDetailsSchema } from "@/lib/schemas/bank.schema";
import type { BankDetailsFormData, ICreateSubaccount } from "@/types";
import type {
  BankBranch,
  BankProfile,
  PayoutBank,
  UseBankProps,
} from "@/types/payout-types";

const toForm = (data: UseBankProps["initialData"]) => ({
  accountNumber: data?.account_number || "",
  bankName: data?.bank_name || "",
  accountName: data?.account_name || "",
  sub_account_code: data?.sub_account_code || "",
  payoutCountry: data?.payout_country || "NG",
  branchCode: "",
});

const profileKey = (profile: BankProfile) =>
  `${profile.account_number}-${profile.bank_name}-${profile.account_name}`;

async function requestData(url: string, body?: object) {
  const response = await fetch(
    url,
    body && {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  const result = await response.json();
  if (!result.success) throw new Error(result.error);
  return result.data;
}

export function useBank({ initialData, userId, businessEmail }: UseBankProps) {
  const queryClient = useQueryClient();
  const [formData, setFormData] = useState(() => toForm(initialData));
  const [hasUserInteracted, setHasUserInteracted] = useState(false);
  const lastInitialDataRef = useRef<string>("");
  const country = formData.payoutCountry;
  const isAbroad = isForeignPayoutCountry(country);
  const { errors, validate, clearError } = useValidator({
    store: formData,
    schema: bankDetailsSchema,
  });

  const bankQuery = useQuery<PayoutBank[]>({
    queryKey: ["payout-banks", country],
    queryFn: () =>
      requestData(isAbroad ? `/api/banks?country=${country}` : "/api/banks"),
  });
  const banks = bankQuery.data ?? [];
  const bank = banks.find((b) => b.name === formData.bankName);

  const branchQuery = useQuery<BankBranch[]>({
    queryKey: ["payout-branches", bank?.id],
    queryFn: () => requestData(`/api/banks/branches?bankId=${bank?.id}`),
    enabled: isAbroad && Boolean(bank?.id),
  });

  useEffect(() => {
    if (!initialData) return;

    const currentKey = profileKey(initialData);

    if (!hasUserInteracted && currentKey !== lastInitialDataRef.current) {
      setFormData(toForm(initialData));
      lastInitialDataRef.current = currentKey;
    }
  }, [initialData, hasUserInteracted]);

  const verification = useMutation({
    mutationFn: (input: { accountNumber: string; bankCode: string }) =>
      requestData("/api/banks/verify", input),
    onSuccess: (data) => {
      setFormData((prev) => ({ ...prev, accountName: data.account_name }));
      toast({
        title: "Account verified",
        description:
          "Your bank account details were successfully verified. Please review and save to continue.",
      });
    },
  });

  // Name lookup is only reliable for Nigerian accounts.
  useEffect(() => {
    if (!hasUserInteracted || isAbroad || !bank) return;
    if (verification.isPending || verification.isError) return;
    if (formData.accountNumber.length >= 10 && !formData.accountName) {
      verification.mutate({
        accountNumber: formData.accountNumber,
        bankCode: bank.code,
      });
    }
  }, [
    hasUserInteracted,
    isAbroad,
    bank,
    formData.accountNumber,
    formData.accountName,
    verification,
  ]);

  const handleBankChange = (
    value: string,
    field: keyof BankDetailsFormData,
  ) => {
    setHasUserInteracted(true);
    clearError(field as keyof typeof errors);
    save.reset();
    const changesAccount = [
      "accountNumber",
      "bankName",
      "payoutCountry",
    ].includes(field);
    if (changesAccount) verification.reset();

    setFormData((prev) => {
      if (field === "payoutCountry") {
        return { ...toForm(undefined), payoutCountry: value };
      }
      const next = { ...prev, [field]: value };
      if (field === "bankName") next.branchCode = "";
      // A hand-typed name abroad is the user's own, not a stale lookup.
      if (changesAccount && !isAbroad) next.accountName = "";
      return next;
    });
  };

  const save = useMutation({
    mutationFn: async () => {
      if (!bank) throw new Error("Bank not found");
      if (!businessEmail) {
        throw new Error("An account email is required to save a bank account");
      }

      const data: ICreateSubaccount = {
        bank_code: bank.code,
        account_number: formData.accountNumber,
        business_name: formData.accountName,
        business_email: businessEmail,
        percentage_charge: 0,
        ...(isAbroad ? { country, branch_code: formData.branchCode } : {}),
      };
      const saved = await requestData("/api/banks/subaccount", data);

      // Foreign accounts are saved by the route; Nigerian ones are saved here.
      if (isAbroad) return saved.profile;
      return updateBankDetails(userId, {
        ...formData,
        sub_account_code: saved.subaccount_code || formData.sub_account_code,
        flutterwave_sub_account_id:
          saved.flutterwave_sub_account_id || undefined,
      });
    },
    onSuccess: (profile) => {
      queryClient.setQueryData(["profile", userId], profile);
      setHasUserInteracted(false);
      lastInitialDataRef.current = profileKey(profile);
      toast({
        title: "Success",
        description: "Bank details updated successfully",
      });
    },
  });

  const handleBankSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate() || save.isPending) return false;
    // The failure is shown from `save.error`.
    return save.mutateAsync().then(
      () => true,
      () => false,
    );
  };

  return {
    isSubmitting: save.isPending,
    isVerifying: verification.isPending,
    verificationError: verification.error?.message,
    errors,
    submitError: save.error?.message,
    banks,
    branches: branchQuery.data ?? [],
    branchListError: branchQuery.error?.message,
    isAbroad,
    isLoadingBanks: bankQuery.isLoading,
    bankListError: bankQuery.error?.message,
    formData,
    handleBankChange,
    handleBankSubmit,
  };
}
