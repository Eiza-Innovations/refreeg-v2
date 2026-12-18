"use client";

import { fieldClass } from "@/app/dashboard/settings/bank-account.shared";
import { Icons } from "@/components/layout/Icons";
import { Eyebrow } from "@/components/ui/eyebrow";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { AccountNameFieldProps } from "@/types/payout-types";

/** Filled by the name lookup in Nigeria; typed by hand elsewhere or if it fails. */
export function AccountNameField({
  value,
  isAbroad,
  isVerifying,
  verificationError,
  error,
  onChange,
}: AccountNameFieldProps) {
  const typedByHand = isAbroad || Boolean(verificationError);

  return (
    <div className="space-y-2">
      <Eyebrow className="text-ink/45">Account name</Eyebrow>
      <div className="relative">
        <Input
          id="accountName"
          name="accountName"
          placeholder={
            isVerifying
              ? "Checking this account..."
              : typedByHand
                ? "Enter the name on the account"
                : "Filled in after the account is checked"
          }
          value={isVerifying ? "" : value}
          onChange={(event) => onChange(event.target.value)}
          readOnly={isVerifying || (!typedByHand && !!value)}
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
      <FieldError message={verificationError || error} />
    </div>
  );
}
