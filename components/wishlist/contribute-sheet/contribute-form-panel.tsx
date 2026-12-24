"use client";

import Link from "next/link";
import { P } from "@/components/marketing/Typography";
import { Button } from "@/components/ui/button";
import { ProviderPicker } from "@/components/giving/provider-picker";
import { WISHLIST_CONTRIBUTION_MIN } from "@/lib/schemas/wishlist.schema";
import { formatCurrency } from "@/lib/utils";
import {
  calculateServiceFee,
  calculateProviderFee,
} from "@/lib/payments/fee-breakdown";
import type {
  ContributeFormState,
  OverfundState,
  PaymentProvider,
} from "@/lib/wishlist/contribute-helpers";

import { AmountPicker } from "./amount-picker";
import { AnonymousToggle, GiftMessageField } from "./gift-fields";
import { GiftContactFields } from "./gift-contact-fields";
import { ContributeSheetHeader } from "./contribute-sheet-header";
import { PaystackFallbackCard } from "./paystack-fallback-card";

export function ContributeFormPanel({
  wishlistTitle,
  itemName,
  amount,
  form,
  overfund,
  remaining,
  busy,
  amountError,
  messageError,
  showName,
  showEmail,
  signInHref,
  nameError,
  emailError,
  onName,
  onEmail,
  showFallback,
  onPreset,
  onOther,
  onAnonymous,
  onMessage,
  onProvider,
  onReview,
  onFallbackSwitch,
  onFallbackRetry,
}: {
  wishlistTitle: string;
  itemName: string;
  amount: number;
  form: ContributeFormState;
  overfund: OverfundState;
  remaining: number;
  busy: boolean;
  amountError?: string;
  messageError?: string;
  showName: boolean;
  showEmail: boolean;
  signInHref?: string;
  nameError?: string;
  emailError?: string;
  onName: (value: string) => void;
  onEmail: (value: string) => void;
  showFallback: boolean;
  onPreset: (value: number | "other") => void;
  onOther: (value: string) => void;
  onAnonymous: (checked: boolean) => void;
  onMessage: (value: string) => void;
  onProvider: (provider: PaymentProvider) => void;
  onReview: () => void;
  onFallbackSwitch: (provider: "paystack" | "flutterwave") => void;
  onFallbackRetry: () => void;
}) {
  const { splitNotice } = overfund;
  const itemAlreadyFunded = remaining <= 0;

  const serviceFee = calculateServiceFee(amount, form.provider);
  const providerFee = calculateProviderFee(amount, form.provider);
  const fees = serviceFee + providerFee;
  const total = amount + fees;

  return (
    <div className="rounded-3xl bg-surface p-6 sm:p-7">
      <ContributeSheetHeader>
        <p className="text-[13px] text-ink/55">{wishlistTitle}</p>
        <p className="mt-0.5 font-semibold leading-snug text-ink">{itemName}</p>
      </ContributeSheetHeader>

      <AmountPicker
        preset={form.preset}
        other={form.other}
        remaining={remaining}
        overfund={overfund}
        amountError={amountError}
        onPreset={onPreset}
        onOther={onOther}
      />

      <AnonymousToggle checked={form.isAnonymous} onChange={onAnonymous} />

      <GiftContactFields
        form={form}
        showName={showName && !form.isAnonymous}
        showEmail={showEmail}
        nameError={nameError}
        emailError={emailError}
        disabled={busy}
        onName={onName}
        onEmail={onEmail}
      />

      {signInHref && (
        <P className="mt-3 text-ink/70">
          Already have an account?{" "}
          <Link
            href={signInHref}
            className="font-semibold text-blue-accent underline"
          >
            Sign in
          </Link>{" "}
          or claim this gift later from My giving.
        </P>
      )}

      <GiftMessageField
        value={form.message}
        onChange={onMessage}
        error={messageError}
      />

      <ProviderPicker
        value={form.provider}
        onChange={onProvider}
        disabled={busy}
      />

      {splitNotice && (
        <p className="mt-3 text-sm leading-5 text-ink/70" role="note">
          {splitNotice}
        </p>
      )}

      <Button
        variant="ink"
        onClick={onReview}
        disabled={
          busy || amount < WISHLIST_CONTRIBUTION_MIN || overfund.overfundBlocked
        }
        className="mt-6 h-14 w-full rounded-2xl text-base font-semibold"
      >
        Review gift
      </Button>

      {/* {!itemAlreadyFunded &&
        amount >= WISHLIST_CONTRIBUTION_MIN &&
        fees > 0 && (
          <p className="mt-2 text-center text-xs text-ink/55">
            {formatCurrency(total)} total, including {formatCurrency(fees)} in
            fees
          </p>
        )} */}

      {showFallback && (
        <PaystackFallbackCard
          busy={busy}
          onSwitchProvider={onFallbackSwitch}
          onRetry={onFallbackRetry}
        />
      )}
    </div>
  );
}
