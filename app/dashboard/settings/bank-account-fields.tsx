"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Eyebrow } from "@/components/ui/eyebrow";
import { CalloutBanner } from "@/components/ui/callout-banner";
import {
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { BankCombobox } from "./bank-combobox";
import { payoutCountryOptions } from "@/lib/options/payout-country.options";
import { Icons } from "@/components/layout/Icons";
import { useBank } from "@/hooks/use-bank";
import { sendBankAccountAddedEmail } from "@/actions/mail/own-account-email-actions";
import { FieldError } from "@/components/ui/field-error";
import { payoutCountryNeedsBranch } from "@/lib/payments/payout-country";
import type { BankAccountFieldsProps } from "@/types/payout-types";
import { cn } from "@/lib/utils";
import { fieldClass } from "./bank-account.shared";

export function BankAccountFields({
  mode,
  profile,
  userId,
  businessEmail,
  onSaved,
}: BankAccountFieldsProps) {
  const {
    isSubmitting,
    isVerifying,
    banks,
    branches,
    isAbroad,
    isLoadingBanks,
    bankListError,
    verificationFailed,
    errors,
    submitError,
    formData,
    handleBankChange,
    handleBankSubmit,
  } = useBank({
    initialData: profile,
    userId,
    businessEmail,
  });

  const needsBranch = payoutCountryNeedsBranch(formData.payoutCountry);

  const handleSubmit = async (e: React.FormEvent) => {
    const saved = await handleBankSubmit(e);
    if (!saved) return;

    await sendBankAccountAddedEmail({
      bankName: formData.bankName,
      accountNumber: formData.accountNumber,
      accountName: formData.accountName,
    }).catch(() => undefined);

    onSaved({
      account_number: formData.accountNumber,
      bank_name: formData.bankName,
      account_name: formData.accountName,
      sub_account_code: isAbroad ? null : formData.sub_account_code,
      payout_country: isAbroad ? formData.payoutCountry : null,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="px-6 pb-6 pt-7 sm:px-7 sm:pb-7 sm:pt-8"
    >
      <DialogHeader className="space-y-2 text-left">
        <DialogTitle className="font-fraunces text-[28px] font-semibold leading-tight text-ink">
          {mode === "edit" ? "Edit bank account" : "Add bank account"}
        </DialogTitle>
        <DialogDescription className="text-sm leading-6 text-ink/60">
          Donations to causes you list are paid into this account.
        </DialogDescription>
      </DialogHeader>

      <div className="mt-6 space-y-5">
        <div className="space-y-2">
          <Eyebrow className="text-ink/45">Country</Eyebrow>
          <Select
            value={formData.payoutCountry}
            onValueChange={(value) => handleBankChange(value, "payoutCountry")}
          >
            <SelectTrigger aria-label="Country" className={fieldClass}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {payoutCountryOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Eyebrow className="text-ink/45">Account number</Eyebrow>
          <Input
            id="accountNumber"
            name="accountNumber"
            inputMode="numeric"
            placeholder={isAbroad ? "Account number" : "10-digit NUBAN"}
            value={formData.accountNumber}
            onChange={(e) => handleBankChange(e.target.value, "accountNumber")}
            className={fieldClass}
            required
          />
          <FieldError message={errors.accountNumber} />
        </div>

        <BankCombobox
          label="Bank"
          placeholder={isLoadingBanks ? "Loading banks..." : "Select your bank"}
          options={banks}
          value={formData.bankName}
          disabled={isLoadingBanks}
          onSelect={(name) => handleBankChange(name, "bankName")}
        />
        <FieldError message={bankListError || errors.bankName} />

        {needsBranch ? (
          <BankCombobox
            label="Branch"
            placeholder="Select your branch"
            options={branches}
            value={
              branches.find((b) => b.code === formData.branchCode)?.name ?? ""
            }
            disabled={branches.length === 0}
            onSelect={(name) =>
              handleBankChange(
                branches.find((b) => b.name === name)?.code ?? "",
                "branchCode",
              )
            }
          />
        ) : null}
        <FieldError message={errors.branchCode} />

        <div className="space-y-2">
          <Eyebrow className="text-ink/45">Account name</Eyebrow>
          <div className="relative">
            <Input
              id="accountName"
              name="accountName"
              placeholder={
                isVerifying
                  ? "Checking this account..."
                  : verificationFailed || isAbroad
                    ? "Enter the name on the account"
                    : "Filled in after the account is checked"
              }
              value={isVerifying ? "" : formData.accountName}
              onChange={(e) => handleBankChange(e.target.value, "accountName")}
              readOnly={
                isVerifying ||
                (!isAbroad && !!formData.accountName && !verificationFailed)
              }
              className={cn(
                fieldClass,
                isVerifying && "bg-bone text-ink/50 italic",
              )}
              required
            />
            {isVerifying ? (
              <div className="absolute right-3 top-1/2 -translate-y-1/2">
                <Icons.spinner className="h-4 w-4 animate-spin text-ink/40" />
              </div>
            ) : null}
          </div>
          <FieldError
            message={
              verificationFailed
                ? "The name on this account could not be confirmed. Enter it exactly as it appears on the bank record."
                : errors.accountName
            }
          />
        </div>

        <CalloutBanner
          variant="forest"
          title="Paid out to this account"
          description="When someone gives to a cause you list, the donation is sent here."
        />

        <FieldError message={submitError} />

        <Button
          type="submit"
          variant="ink"
          size="lg"
          className="w-full"
          disabled={isSubmitting}
        >
          {isSubmitting ? (
            <>
              <Icons.spinner className="mr-2 h-4 w-4 animate-spin" />
              Saving
            </>
          ) : mode === "edit" ? (
            "Save changes"
          ) : (
            "Save bank account"
          )}
        </Button>
      </div>
    </form>
  );
}
