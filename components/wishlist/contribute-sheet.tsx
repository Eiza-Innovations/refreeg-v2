"use client";

import { useMemo, useState } from "react";

import { Dialog, DialogTitle } from "@/components/ui/dialog";
import { ResponsiveDialogContent } from "@/components/ui/responsive-dialog-content";
import { usePayment } from "@/hooks/use-payment";
import type {
  InitializePaymentOutcome,
  PaymentInitializeError,
} from "@/types/payment-types";
import { useValidator } from "@/hooks/use-validator";
import { rememberAbandonedGift } from "@/lib/wishlist/gift-reminder";
import { wishlistPublicPath } from "@/lib/wishlist/slug";
import { wishlistContributionSchema } from "@/lib/schemas/wishlist.schema";
import {
  calculateProviderFee,
  calculateServiceFee,
} from "@/lib/payments/fee-breakdown";
import type { WishlistItem } from "@/types";

import {
  buildReceivedCallbackUrl,
  buildSignInHref,
  computeOverfundState,
  resolveAmount,
  resolveGiverName,
  type PaymentProvider,
} from "@/lib/wishlist/contribute-helpers";
import { useContributeForm } from "@/hooks/use-contribute-form";
import { ContributeFormPanel } from "./contribute-sheet/contribute-form-panel";
import { ConfirmGiftPanel } from "./contribute-sheet/confirm-gift-panel";
import { SplitPreviewPanel } from "./contribute-sheet/split-preview-panel";

export interface ContributeSheetProps {
  item: WishlistItem;
  items: WishlistItem[];
  wishlistTitle: string;
  wishlistSlug: string;
  ownerUsername: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  viewer: {
    id: string;
    name: string;
    email: string;
    defaultAnonymous?: boolean;
  } | null;
  initialAmount?: number;
}

export function ContributeSheet({
  item,
  items,
  wishlistTitle,
  wishlistSlug,
  ownerUsername,
  open,
  onOpenChange,
  viewer,
  initialAmount,
}: ContributeSheetProps) {
  const { initializePayment, isLoading } = usePayment();
  const [stage, setStage] = useState<"form" | "confirm" | "split">("form");
  const [redirecting, setRedirecting] = useState(false);
  const [splitQuote, setSplitQuote] = useState<
    InitializePaymentOutcome["quote"] | null
  >(null);
  const [showFallback, setShowFallback] = useState(false);
  const { form, setField } = useContributeForm(initialAmount, viewer);

  const busy = isLoading || redirecting;
  const amount = resolveAmount(form);
  const overfund = useMemo(
    () => computeOverfundState({ item, items, amount }),
    [item, items, amount],
  );
  const giverName = resolveGiverName(form, viewer?.name);
  const giverEmail = (viewer?.email || form.email).trim();

  const { errors, validate, clearError } = useValidator({
    store: {
      amount,
      name: viewer?.name || form.name,
      email: giverEmail,
      message: form.message,
      isAnonymous: form.isAnonymous,
    },
    schema: wishlistContributionSchema,
  });

  const serviceFee = calculateServiceFee(amount);
  const providerFee = calculateProviderFee(amount, form.provider);

  const review = () => {
    if (overfund.overfundBlocked || !validate()) return;
    setStage("confirm");
  };

  const give = async (
    providerOverride?: PaymentProvider,
    confirmSplit = false,
  ) => {
    if (busy || overfund.overfundBlocked || !validate()) {
      if (!busy) setStage("form");
      return;
    }
    const payWith = providerOverride ?? form.provider;
    setRedirecting(true);
    try {
      const outcome = await initializePayment({
        email: giverEmail,
        amount,
        wishlistItemId: item.id,
        id: viewer?.id,
        full_name: giverName === "Anonymous" ? "" : giverName,
        serviceFee,
        paymentProvider: payWith,
        subaccounts: [],
        message: form.message.trim(),
        isAnonymous: form.isAnonymous,
        confirmSplit: confirmSplit || undefined,
        callbackUrl: buildReceivedCallbackUrl(
          window.location.origin,
          ownerUsername,
          wishlistSlug,
        ),
      });
      if (outcome?.code === "overflow_split") {
        setRedirecting(false);
        setSplitQuote(outcome.quote);
        setStage("split");
      }
    } catch (error) {
      setRedirecting(false);
      const initError = error as PaymentInitializeError;
      if (
        payWith === "paystack" &&
        initError?.code === "provider_unavailable" &&
        initError?.fallbackAvailable
      ) {
        setShowFallback(true);
      }
    }
  };

  const close = (next: boolean) => {
    if (!next) {
      setStage("form");
      setRedirecting(false);
      setSplitQuote(null);
      // Guest contact details are for checkout/receipt only, not remarketing.
      if (viewer && giverEmail) {
        rememberAbandonedGift({
          email: giverEmail,
          giverName: giverName === "Anonymous" ? "" : giverName,
          itemName: item.name,
          wishlistTitle,
          wishlistUrl: `${window.location.origin}${wishlistPublicPath({
            ownerUsername,
            slug: wishlistSlug,
          })}`,
          attemptedAt: new Date().toISOString(),
        });
      }
    }
    onOpenChange(next);
  };

  const dialogTitle =
    stage === "form"
      ? `Give toward ${item.name}`
      : stage === "split"
        ? "Share your gift across items"
        : "Confirm your gift";

  return (
    <Dialog open={open} onOpenChange={close}>
      <ResponsiveDialogContent className="max-h-[92vh] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden border-none bg-transparent p-0 shadow-none sm:max-w-[452px] [&>button]:hidden">
        <DialogTitle className="sr-only">{dialogTitle}</DialogTitle>

        {stage === "form" ? (
          <ContributeFormPanel
            wishlistTitle={wishlistTitle}
            itemName={item.name}
            amount={amount}
            form={form}
            overfund={overfund}
            remaining={overfund.remaining}
            busy={busy}
            amountError={errors.amount}
            messageError={errors.message}
            showName={!viewer?.name}
            showEmail={!viewer?.email}
            signInHref={
              viewer
                ? undefined
                : buildSignInHref({
                    ownerUsername,
                    slug: wishlistSlug,
                    itemId: item.id,
                    amount,
                  })
            }
            nameError={errors.name}
            emailError={errors.email}
            onName={(value) => {
              setField("name", value);
              clearError("name");
            }}
            onEmail={(value) => {
              setField("email", value);
              clearError("email");
            }}
            showFallback={showFallback}
            onPreset={(value) => {
              setField("preset", value);
              clearError("amount");
            }}
            onOther={(value) => {
              setField("other", value);
              clearError("amount");
            }}
            onAnonymous={(checked) => {
              setField("isAnonymous", checked);
              clearError("name");
            }}
            onMessage={(value) => setField("message", value)}
            onProvider={(provider) => setField("provider", provider)}
            onReview={review}
            onFallbackSwitch={(provider) => {
              setShowFallback(false);
              setField("provider", provider);
              give(provider);
            }}
            onFallbackRetry={() => {
              setShowFallback(false);
              give("paystack");
            }}
          />
        ) : stage === "split" && splitQuote ? (
          <SplitPreviewPanel
            itemName={item.name}
            targetItemId={item.id}
            amount={amount}
            quote={splitQuote}
            busy={busy}
            showFallback={showFallback}
            onConfirm={() => give(undefined, true)}
            onBack={() => {
              setSplitQuote(null);
              setStage("form");
            }}
            onFallbackSwitch={(provider) => {
              setShowFallback(false);
              setField("provider", provider);
              give(provider);
            }}
            onFallbackRetry={() => {
              setShowFallback(false);
              give("paystack");
            }}
          />
        ) : (
          <ConfirmGiftPanel
            itemName={item.name}
            amount={amount}
            serviceFee={serviceFee}
            providerFee={providerFee}
            giverName={giverName}
            receiptEmail={!viewer?.email ? giverEmail : undefined}
            form={form}
            overfund={overfund}
            busy={busy}
            showFallback={showFallback}
            onConfirm={() => give()}
            onBack={() => setStage("form")}
            onFallbackSwitch={(provider) => {
              setShowFallback(false);
              setField("provider", provider);
              give(provider);
            }}
            onFallbackRetry={() => {
              setShowFallback(false);
              give("paystack");
            }}
          />
        )}
      </ResponsiveDialogContent>
    </Dialog>
  );
}
