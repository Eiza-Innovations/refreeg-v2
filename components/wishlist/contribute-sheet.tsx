"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";

import { Dialog, DialogClose, DialogTitle } from "@/components/ui/dialog";
import { ResponsiveDialogContent } from "@/components/ui/responsive-dialog-content";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Icons } from "@/components/layout/Icons";
import {
  usePayment,
  type PaymentInitializeError,
  type InitializePaymentOutcome,
} from "@/hooks/use-payment";
import { useValidator } from "@/hooks/use-validator";
import { rememberAbandonedGift } from "@/lib/wishlist/gift-reminder";
import { wishlistPublicPath } from "@/lib/wishlist/slug";
import {
  WISHLIST_CONTRIBUTION_MIN,
  wishlistContributionSchema,
} from "@/lib/schemas/wishlist.schema";
import { calculateProviderFee, calculateServiceFee, cn } from "@/lib/utils";
import { formatNaira } from "@/components/giving/format";
import { itemRemaining, otherRemaining } from "@/lib/wishlist/remaining";
import type { WishlistItem } from "@/types";

type Provider = "paystack" | "flutterwave";

const PRESETS = [1000, 2500, 5000, 10000];

const label =
  "text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/55";

export interface ContributeSheetProps {
  item: WishlistItem;
  /** Every item on the wishlist, so the cap can be computed client-side. */
  items: WishlistItem[];
  wishlistTitle: string;
  wishlistSlug: string;
  ownerUsername: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  viewer: { id: string; name: string; email: string } | null;
  /** Amount restored from a ?amount= URL (post-login return). */
  initialAmount?: number;
}

function initialStateFor(initialAmount?: number) {
  if (
    initialAmount &&
    PRESETS.includes(initialAmount as (typeof PRESETS)[number])
  ) {
    return { preset: initialAmount as number | "other", other: "" };
  }
  if (initialAmount && initialAmount > 0) {
    return { preset: "other" as const, other: String(initialAmount) };
  }
  return { preset: 2500 as number | "other", other: "" };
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
  const [splitQuote, setSplitQuote] = useState<
    InitializePaymentOutcome["quote"] | null
  >(null);
  const [showFallback, setShowFallback] = useState(false);
  const [form, setForm] = useState(() => ({
    ...initialStateFor(initialAmount),
    provider: "paystack" as Provider,
    name: "",
    email: "",
    message: "",
    isAnonymous: false,
  }));

  const amount =
    form.preset === "other" ? Number(form.other) || 0 : form.preset;
  const remaining = itemRemaining(item);
  const otherRoom = otherRemaining(items, item.id);
  // Cases (PATCHES 0003): the button is enabled only when the wishlist can
  // absorb the amount (cases 1, 2, 4a). Cases 3 and 4b disable it.
  const overfundBlocked = otherRoom === 0 && amount > remaining;
  const capMessage =
    otherRoom === 0
      ? remaining <= 0
        ? "This item is fully funded."
        : amount > remaining
          ? `Only ${formatNaira(remaining)} can be given.`
          : null
      : null;
  const splitNotice =
    otherRoom > 0 && amount > remaining
      ? remaining > 0
        ? `${formatNaira(remaining)} goes to this item, ${formatNaira(amount - remaining)} goes to other items on this wishlist.`
        : "This item is fully funded. Your gift will go to other items on this wishlist."
      : null;
  const { errors, validate, clearError } = useValidator({
    store: {
      amount,
      name: viewer?.name || form.name,
      email: viewer?.email || form.email,
      message: form.message,
      isAnonymous: form.isAnonymous,
    },
    schema: wishlistContributionSchema,
  });

  const fees = useMemo(
    () =>
      calculateServiceFee(amount, form.provider) +
      calculateProviderFee(amount, form.provider),
    [amount, form.provider],
  );

  const setField = <K extends keyof typeof form>(
    key: K,
    value: (typeof form)[K],
  ) => setForm((current) => ({ ...current, [key]: value }));

  const giverName =
    form.isAnonymous || !(viewer?.name || form.name).trim()
      ? "Anonymous"
      : (viewer?.name || form.name).trim();

  const review = () => {
    // An amount above this item's remaining need is allowed: the server
    // proposes a split across open items for the giver to confirm (or
    // refuses with a clear message when nothing fits).
    if (!validate()) return;
    setStage("confirm");
  };

  const give = async (providerOverride?: Provider, confirmSplit = false) => {
    const payWith = providerOverride ?? form.provider;
    try {
      const outcome = await initializePayment({
        email: (viewer?.email || form.email).trim(),
        amount,
        wishlistItemId: item.id,
        id: viewer?.id || "",
        full_name: giverName === "Anonymous" ? "" : giverName,
        serviceFee: calculateServiceFee(amount, payWith),
        paymentProvider: payWith,
        subaccounts: [],
        message: form.message.trim(),
        isAnonymous: form.isAnonymous,
        confirmSplit: confirmSplit || undefined,
        callbackUrl: `${window.location.origin}${wishlistPublicPath({
          ownerUsername: ownerUsername,
          slug: wishlistSlug,
        })}/received`,
      });
      if (outcome?.code === "overflow_split") {
        setSplitQuote(outcome.quote);
        setStage("split");
      }
    } catch (error) {
      const initError = error as PaymentInitializeError;
      // Only a failed Paystack attempt (with the server confirming the
      // fallback) opens the Flutterwave card — never a failed fallback.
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
      setSplitQuote(null);
      const giverEmail = (viewer?.email || form.email).trim();
      if (giverEmail) {
        rememberAbandonedGift({
          email: giverEmail,
          giverName: giverName === "Anonymous" ? "" : giverName,
          itemName: item.name,
          wishlistTitle,
          wishlistUrl: `${window.location.origin}${wishlistPublicPath({
            ownerUsername: ownerUsername,
            slug: wishlistSlug,
          })}`,
          attemptedAt: new Date().toISOString(),
        });
      }
    }
    onOpenChange(next);
  };

  // Shown after Paystack could not take the payment and the server allowed
  // the backup. One card, reused on both sheet stages.
  const fallbackCard = showFallback ? (
    <div
      role="alert"
      className="mt-5 rounded-2xl border border-hairline bg-bone p-4"
    >
      <p className="text-sm font-semibold text-ink">
        Paystack is unavailable right now
      </p>
      <p className="mt-1 text-[13px] leading-5 text-ink/55">
        Your gift is safe — finish this payment with our backup provider,
        Flutterwave, or try Paystack again in a moment.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          variant="ink"
          size="sm"
          disabled={isLoading}
          onClick={() => {
            setShowFallback(false);
            setField("provider", "flutterwave");
            give("flutterwave");
          }}
        >
          {isLoading ? (
            <>
              <Icons.spinner className="mr-2 h-4 w-4 animate-spin" />
              Opening payment…
            </>
          ) : (
            "Continue with Flutterwave"
          )}
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={isLoading}
          onClick={() => {
            setShowFallback(false);
            give("paystack");
          }}
        >
          Try Paystack again
        </Button>
      </div>
    </div>
  ) : null;

  // Wishlist gifts are account-bound (campaigns stay guest-friendly), so a
  // signed-out visitor gets a sign-in card instead of the form. The link
  // carries the item and amount so sign-in lands right back here.
  const backPath = wishlistPublicPath({ ownerUsername, slug: wishlistSlug });
  const returnParams = new URLSearchParams({ item: item.id });
  if (amount >= WISHLIST_CONTRIBUTION_MIN) {
    returnParams.set("amount", String(amount));
  }
  const signInHref = `/auth/signin?redirect=${encodeURIComponent(
    `${backPath}?${returnParams.toString()}`,
  )}`;

  return (
    <Dialog open={open} onOpenChange={close}>
      <ResponsiveDialogContent className="max-h-[92vh] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden border-none bg-transparent p-0 shadow-none sm:max-w-[452px] [&>button]:hidden">
        <DialogTitle className="sr-only">
          {!viewer
            ? "Sign in to give"
            : stage === "form"
              ? `Give toward ${item.name}`
              : stage === "split"
                ? "Share your gift across items"
                : "Confirm your gift"}
        </DialogTitle>

        {!viewer ? (
          <div className="rounded-3xl bg-surface p-6 sm:p-7">
            <div className="flex items-start gap-4 border-b border-hairline pb-5">
              <div className="min-w-0 flex-1">
                <p className="text-[13px] text-ink/55">{wishlistTitle}</p>
                <p className="mt-0.5 font-semibold leading-snug text-ink">
                  {item.name}
                </p>
              </div>
              <DialogClose
                className="rounded-full p-1 text-ink/60 transition-colors hover:bg-ink/5 hover:text-ink"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </DialogClose>
            </div>
            <div className="py-8 text-center">
              <p className="font-fraunces text-2xl text-ink">Sign in to give</p>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-ink/70">
                It takes a minute, and you&apos;ll come straight back to this
                gift.
              </p>
              <Link href={signInHref}>
                <Button variant="ink" className="mt-6 h-12 w-full rounded-2xl">
                  Sign in to give
                </Button>
              </Link>
              <p className="mt-3 text-xs text-ink/50">
                New here? The same link takes you to sign-up and back.
              </p>
            </div>
          </div>
        ) : stage === "form" ? (
          <div className="rounded-3xl bg-surface p-6 sm:p-7">
            <div className="flex items-start gap-4 border-b border-hairline pb-5">
              <div className="min-w-0 flex-1">
                <p className="text-[13px] text-ink/55">{wishlistTitle}</p>
                <p className="mt-0.5 font-semibold leading-snug text-ink">
                  {item.name}
                </p>
              </div>
              <DialogClose
                className="rounded-full p-1 text-ink/60 transition-colors hover:bg-ink/5 hover:text-ink"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </DialogClose>
            </div>

            <p className={cn(label, "mt-5")}>Amount</p>
            <div
              className="mt-3 grid grid-cols-5 gap-2"
              role="radiogroup"
              aria-label="Choose an amount"
            >
              {[...PRESETS, "other" as const].map((value) => {
                const over = value !== "other" && value > remaining;
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={form.preset === value}
                    disabled={over}
                    onClick={() => {
                      setField("preset", value);
                      clearError("amount");
                    }}
                    className={cn(
                      "h-11 rounded-xl border text-[13px] font-semibold transition-colors",
                      form.preset === value
                        ? "border-ink bg-ink text-ink-foreground"
                        : "border-hairline bg-surface text-ink hover:border-ink/30",
                      "disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-hairline",
                    )}
                  >
                    {value === "other"
                      ? "Other"
                      : value >= 1000
                        ? `₦${value / 1000}k`
                        : `₦${value}`}
                  </button>
                );
              })}
            </div>
            {remaining < WISHLIST_CONTRIBUTION_MIN && !capMessage && (
              <p className="mt-2 text-[13px] leading-5 text-ink/55">
                Only ₦{remaining.toLocaleString()} of this goal is left, smaller
                than the ₦{WISHLIST_CONTRIBUTION_MIN} minimum, so this item
                can&apos;t take another gift.
              </p>
            )}
            {form.preset === "other" && (
              <input
                type="number"
                inputMode="numeric"
                min={WISHLIST_CONTRIBUTION_MIN}
                autoFocus
                value={form.other}
                onChange={(e) => {
                  setField("other", e.target.value);
                  clearError("amount");
                }}
                placeholder="Amount in naira"
                aria-label="Amount in naira"
                className="mt-2.5 h-12 w-full rounded-xl border border-hairline bg-bone px-4 text-[15px] text-ink outline-none focus:border-ink/40"
              />
            )}
            {errors.amount && (
              <p className="mt-2 text-sm font-medium text-rust" role="alert">
                {errors.amount}
              </p>
            )}
            {capMessage && !errors.amount && (
              <p className="mt-2 text-sm font-medium text-rust" role="alert">
                {capMessage}
              </p>
            )}

            <div className="mt-5 flex items-start justify-between gap-4 rounded-2xl border border-hairline p-3.5">
              <div>
                <p className="text-sm font-semibold text-ink">
                  Give anonymously
                </p>
                <p className="mt-0.5 text-[13px] leading-5 text-ink/55">
                  Hide your name publicly. The owner still sees your contact so
                  they can thank you.
                </p>
              </div>
              <Switch
                checked={form.isAnonymous}
                onCheckedChange={(checked) => setField("isAnonymous", checked)}
                aria-label="Give anonymously"
              />
            </div>

            <label htmlFor="gift-message" className={cn(label, "mt-5 block")}>
              Message{" "}
              <span className="normal-case text-ink/40">(optional)</span>
            </label>
            <textarea
              id="gift-message"
              value={form.message}
              maxLength={280}
              rows={2}
              onChange={(e) => setField("message", e.target.value)}
              placeholder="Say something to the person you're gifting."
              className="mt-2 w-full rounded-xl border border-hairline bg-bone px-4 py-3 text-sm text-ink outline-none focus:border-ink/40"
            />
            {errors.message && (
              <p className="mt-2 text-sm font-medium text-rust" role="alert">
                {errors.message}
              </p>
            )}

            {splitNotice && (
              <p className="mt-3 text-sm leading-5 text-ink/70" role="note">
                {splitNotice}
              </p>
            )}
            <Button
              variant="ink"
              onClick={review}
              disabled={
                isLoading ||
                amount < WISHLIST_CONTRIBUTION_MIN ||
                overfundBlocked
              }
              className="mt-6 h-14 w-full rounded-2xl text-base font-semibold"
            >
              Review gift
            </Button>
            {fallbackCard}
            {amount >= WISHLIST_CONTRIBUTION_MIN && fees > 0 && (
              <p className="mt-2 text-center text-xs text-ink/55">
                {formatNaira(amount + fees)} total, including{" "}
                {formatNaira(fees)} in fees
              </p>
            )}
          </div>
        ) : stage === "split" && splitQuote ? (
          <div className="rounded-3xl bg-surface p-6 sm:p-7">
            <div className="flex items-start justify-between gap-4 border-b border-hairline pb-5">
              <Eyebrow className="text-forest">Share your gift</Eyebrow>
              <DialogClose
                className="rounded-full p-1 text-ink/60 transition-colors hover:bg-ink/5 hover:text-ink"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </DialogClose>
            </div>

            <div className="mt-5">
              <p className="font-fraunces text-2xl leading-snug text-ink">
                &ldquo;{item.name}&rdquo; can&apos;t take all of{" "}
                {formatNaira(amount)} right now
              </p>
              <p className="mt-2 text-sm leading-6 text-ink/70">
                Someone else may have funded it while you were paying. Your
                whole gift stays on this wishlist — here is how it would be
                shared. Nothing is charged until you confirm.
              </p>
            </div>

            <ul className="mt-5 space-y-2.5">
              {splitQuote.parts.map((part) => (
                <li
                  key={part.itemId}
                  className="flex items-baseline justify-between gap-3 rounded-2xl border border-hairline px-4 py-3"
                >
                  <span className="min-w-0 text-sm text-ink">
                    {part.itemId === item.id ? "Finish " : "Give toward "}
                    <span className="font-semibold">{part.itemName}</span>
                  </span>
                  <span className="shrink-0 text-sm font-semibold text-forest">
                    {formatNaira(part.amount)}
                  </span>
                </li>
              ))}
            </ul>
            {splitQuote.residue > 0 && (
              <p className="mt-3 text-sm text-rust" role="alert">
                This wishlist can only take {formatNaira(splitQuote.capacity)}{" "}
                more right now. Nothing will be charged.
              </p>
            )}

            <Button
              variant="lime"
              onClick={() => give(undefined, true)}
              disabled={isLoading}
              aria-busy={isLoading}
              className="mt-6 h-14 w-full rounded-2xl text-base font-semibold text-ink shadow-[0_10px_24px_-10px_hsl(var(--forest)/0.6)]"
            >
              {isLoading ? (
                <>
                  <Icons.spinner className="mr-2 h-4 w-4 animate-spin" />
                  Opening payment…
                </>
              ) : (
                `Confirm split & pay ${formatNaira(amount)}`
              )}
            </Button>
            {fallbackCard}
            <button
              type="button"
              onClick={() => {
                setSplitQuote(null);
                setStage("form");
              }}
              className="mt-3 w-full text-center text-[13px] font-semibold text-blue-accent hover:underline"
            >
              Back to edit
            </button>
          </div>
        ) : (
          <div className="rounded-3xl bg-surface p-6 sm:p-7">
            <div className="flex items-start justify-between gap-4 border-b border-hairline pb-5">
              <Eyebrow className="text-forest">Confirm your gift</Eyebrow>
              <DialogClose
                className="rounded-full p-1 text-ink/60 transition-colors hover:bg-ink/5 hover:text-ink"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </DialogClose>
            </div>

            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-ink/55">Gift</dt>
                <dd className="font-semibold text-ink">{item.name}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-ink/55">Amount</dt>
                <dd className="font-semibold text-ink">
                  {formatNaira(amount)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-ink/55">Fees</dt>
                <dd className="text-ink">{formatNaira(fees)}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 border-t border-hairline pt-3">
                <dt className="text-ink/55">You pay</dt>
                <dd className="font-fraunces text-xl font-medium text-ink">
                  {formatNaira(amount + fees)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-ink/55">From</dt>
                <dd className="text-ink">{giverName}</dd>
              </div>
              {form.message.trim() && (
                <div className="flex items-start justify-between gap-4">
                  <dt className="shrink-0 text-ink/55">Note</dt>
                  <dd className="text-right italic text-ink">
                    “{form.message.trim()}”
                  </dd>
                </div>
              )}
            </dl>

            {splitNotice && (
              <p className="mt-3 text-sm leading-5 text-ink/70" role="note">
                {splitNotice}
              </p>
            )}

            <Button
              variant="lime"
              onClick={() => give()}
              disabled={isLoading}
              aria-busy={isLoading}
              className="mt-6 h-14 w-full rounded-2xl text-base font-semibold text-ink shadow-[0_10px_24px_-10px_hsl(var(--forest)/0.6)]"
            >
              {isLoading ? (
                <>
                  <Icons.spinner className="mr-2 h-4 w-4 animate-spin" />
                  Opening payment…
                </>
              ) : (
                `Give ${formatNaira(amount)}`
              )}
            </Button>
            {fallbackCard}
            <button
              type="button"
              onClick={() => setStage("form")}
              className="mt-3 w-full text-center text-[13px] font-semibold text-blue-accent hover:underline"
            >
              Back to edit
            </button>
          </div>
        )}
      </ResponsiveDialogContent>
    </Dialog>
  );
}
