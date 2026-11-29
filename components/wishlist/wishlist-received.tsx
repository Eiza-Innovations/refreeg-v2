"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, Check, Loader2, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { getWishlistGiftByReference } from "@/actions/wishlists/wishlist-actions";
import { usePayment } from "@/hooks/use-payment";
import { formatNaira } from "@/components/giving/format";
import { wishlistPublicPath } from "@/lib/wishlist/slug";
import type { WishlistGiftSummary } from "@/types";

const PROVIDER_NAMES: Record<string, string> = {
  paystack: "Paystack",
  flutterwave: "Flutterwave",
};

async function loadGift(reference: string, attempts = 8) {
  for (let i = 0; i < attempts; i++) {
    const result = await getWishlistGiftByReference(reference).catch(
      () => null,
    );
    if (result?.success && result.data) return result.data;
    if (i < attempts - 1) {
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }
  return null;
}

export interface WishlistReceivedProps {
  username: string;
  slug: string;
  reference?: string;
  txRef?: string;
  transactionId?: string;
  provider?: string;
  cancelled: boolean;
}

export function WishlistReceived({
  username,
  slug,
  reference,
  txRef,
  transactionId,
  provider,
  cancelled,
}: WishlistReceivedProps) {
  const backHref = wishlistPublicPath({ ownerUsername: username, slug });
  const { verifyPayment } = usePayment();
  const [status, setStatus] = useState<
    "loading" | "success" | "failed" | "confirming"
  >("loading");
  const [gift, setGift] = useState<WishlistGiftSummary | null>(null);
  const [declined, setDeclined] = useState<{
    amount: number | null;
    provider: string;
  }>({ amount: null, provider: "Paystack" });
  const [rechecking, setRechecking] = useState(false);

  const finalReference = reference || txRef;

  const readPending = () => {
    try {
      const amount = Number(localStorage.getItem("payment_amount"));
      const resolved =
        provider || localStorage.getItem("payment_provider") || "paystack";
      setDeclined({
        amount: Number.isFinite(amount) && amount > 0 ? amount : null,
        provider: PROVIDER_NAMES[resolved] ?? "Paystack",
      });
    } catch {}
  };

  const runVerification = async () => {
    if (cancelled || !finalReference) {
      readPending();
      setStatus("failed");
      return;
    }

    try {
      const outcome = await verifyPayment(
        finalReference,
        provider as "paystack" | "flutterwave" | undefined,
        transactionId || undefined,
      );
      if (!outcome.verified) {
        if (outcome.pending) {
          setStatus("confirming");
          return;
        }
        readPending();
        setStatus("failed");
        return;
      }
      const loadedGift = outcome.gift ?? (await loadGift(finalReference));
      setGift(loadedGift);
      // No success message without the gift: the ledger row must exist
      // before the giver sees a green screen.
      setStatus(loadedGift ? "success" : "confirming");
      try {
        localStorage.removeItem("payment_amount");
      } catch {}
    } catch {
      readPending();
      setStatus("failed");
    }
  };

  useEffect(() => {
    runVerification();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cancelled, provider, reference, transactionId, txRef]);

  // Manual re-check from the confirming screen: the webhook may land a beat
  // after the first verify, so let the giver nudge it instead of staring at a
  // spinner.
  const recheck = async () => {
    if (!finalReference) return;
    setRechecking(true);
    setStatus("loading");
    await runVerification();
    setRechecking(false);
  };

  if (status === "loading" || status === "confirming") {
    const confirming = status === "confirming";
    return (
      <div className="flex min-h-[70vh] items-center justify-center px-4">
        <div className="w-full max-w-md rounded-3xl bg-surface p-7 text-center">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-ink/60" />
          <h1 className="mt-5 font-fraunces text-3xl tracking-tight text-ink">
            Confirming your gift
          </h1>
          <p className="mt-3 text-sm leading-6 text-ink/70">
            {confirming ? (
              <>
                We have the payment. The wishlist is catching up.{" "}
                <span className="font-medium text-rust">
                  Please keep this page open until it is confirmed.
                </span>
              </>
            ) : (
              <>
                This takes a few seconds.{" "}
                <span className="font-medium text-rust">
                  Keep this page open.
                </span>
              </>
            )}
          </p>
          {confirming && (reference || txRef) && (
            <p className="mt-4 rounded-2xl bg-bone px-4 py-3 text-xs text-ink/60">
              Reference{" "}
              <span className="font-semibold text-ink">
                {reference || txRef}
              </span>
            </p>
          )}
          {confirming && (
            <div className="mt-6">
              <Button
                variant="outline"
                onClick={recheck}
                disabled={rechecking}
                className="h-12 w-full rounded-2xl"
              >
                <RefreshCw className="mr-2 h-4 w-4" />
                Check again
              </Button>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (status === "success") {
    return (
      <div className="flex min-h-[70vh] items-center justify-center px-4">
        <div className="w-full max-w-md rounded-3xl bg-surface p-7 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-forest text-lime">
            <Check className="h-6 w-6" strokeWidth={2.5} />
          </span>
          <h1 className="mt-5 font-fraunces text-3xl tracking-tight text-ink">
            Your gift went through
          </h1>
          {gift ? (
            <>
              <p className="mt-2 text-sm text-ink/60">
                {gift.giverName} · {gift.wishlistTitle}
              </p>
              <p className="mt-4 font-fraunces text-5xl tracking-tight text-ink">
                {formatNaira(
                  gift.splits && gift.splits.length > 1
                    ? gift.splits.reduce((sum, part) => sum + part.amount, 0)
                    : gift.amount,
                )}
              </p>
              <p className="mt-2 text-sm text-ink/60">
                toward{" "}
                <span className="font-semibold text-ink">{gift.itemName}</span>
              </p>
              {gift.splits && gift.splits.length > 1 && (
                <ul className="mt-4 space-y-1.5 text-sm text-ink/70">
                  {gift.splits.map((part) => (
                    <li key={`${part.itemName}-${part.amount}`}>
                      {formatNaira(part.amount)} toward{" "}
                      <span className="font-semibold text-ink">
                        {part.itemName}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="mt-2 text-sm text-ink/60">
              It will appear on the wishlist in a moment.
            </p>
          )}
          <div className="mt-6">
            <Link href={backHref}>
              <Button variant="ink" className="h-12 w-full rounded-2xl">
                Back to the wishlist
              </Button>
            </Link>
            <p className="mt-3 text-xs text-ink/50">
              Refreeg emailed you a receipt.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4">
      <div className="w-full max-w-[452px] rounded-3xl bg-surface p-7">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-rust/10 text-rust">
          <AlertCircle className="h-5 w-5" />
        </span>
        <h1 className="mt-5 font-fraunces text-3xl tracking-tight text-ink">
          Your payment didn&apos;t go through
        </h1>
        <p className="mt-3 text-sm leading-6 text-ink/70">
          {declined.provider} didn&apos;t confirm this payment, so the item has
          not been credited. If money did leave your account, it lands on the
          wishlist once the payment clears.
        </p>
        {declined.amount && (
          <div className="mt-5 flex items-center justify-between rounded-2xl bg-bone px-4 py-3.5 text-sm">
            <span className="text-ink/70">Gift</span>
            <span className="font-semibold text-ink">
              ₦{declined.amount.toLocaleString()}
            </span>
          </div>
        )}
        <div className="mt-6 flex flex-col gap-2">
          {finalReference && (
            <Button
              variant="outline"
              onClick={recheck}
              disabled={rechecking}
              className="h-12 w-full rounded-2xl"
            >
              <RefreshCw className="mr-2 h-4 w-4" />
              Try confirming again
            </Button>
          )}
          <Link href={backHref}>
            <Button
              variant="ink"
              className="h-12 w-full rounded-2xl font-semibold"
            >
              Back to the wishlist
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
