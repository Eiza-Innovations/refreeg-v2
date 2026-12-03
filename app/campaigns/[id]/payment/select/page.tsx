"use client";

import { useRouter } from "nextjs-toploader/app";
import { usePaymentProviderSelect } from "@/hooks/use-payment";
import { Icons } from "@/components/layout/Icons";
import { Button } from "@/components/ui/button";
import { CalloutBanner } from "@/components/ui/callout-banner";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Heading, P, Strong } from "@/components/marketing/Typography";
import Image from "next/image";
import {
  resolveFlutterwaveFeeBearer,
  SERVICE_FEE_CAP_NAIRA,
} from "@/lib/payments/fee-breakdown";
import { paymentProviderOptions } from "@/lib/options/payment.options";
import { formatCurrency } from "@/lib/utils";

export default function PaymentProviderSelectPage() {
  const router = useRouter();
  const {
    txData,
    total,
    selectedProvider,
    isLoading,
    paystackUnavailable,
    handleSelectProvider,
  } = usePaymentProviderSelect();

  if (!txData) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream">
        <Icons.spinner className="h-8 w-8 animate-spin text-ink/40" />
      </div>
    );
  }

  const pendingName = paymentProviderOptions.find(
    (p) => p.id === selectedProvider,
  )?.name;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-cream px-4 py-10">
      <div className="w-full max-w-2xl text-center">
        <Eyebrow>Choose payment method</Eyebrow>
        <Heading
          as="h1"
          className="mt-3 text-4xl font-medium text-ink sm:text-5xl"
        >
          {formatCurrency(total, "NGN", { maximumFractionDigits: 0 })}
        </Heading>
        <P className="mt-2 text-sm md:text-sm text-ink/70">
          {paystackUnavailable
            ? "Paystack is unavailable right now. Pick Flutterwave to complete this donation."
            : "Pick how you'd like to complete this donation."}
        </P>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {paymentProviderOptions.map((provider) => (
            <Button
              key={provider.id}
              type="button"
              variant="bare"
              size="bare"
              onClick={() => handleSelectProvider(provider.id)}
              disabled={
                isLoading || (paystackUnavailable && provider.id === "paystack")
              }
              aria-label={`Pay with ${provider.name}`}
              className="group flex h-36 flex-col items-center justify-center gap-2 rounded-xl border border-hairline bg-surface p-4 shadow-subtle transition-colors hover:border-forest hover:shadow-card focus:outline-none focus-visible:ring-2 focus-visible:ring-forest/40 focus-visible:ring-offset-2 focus-visible:ring-offset-cream disabled:opacity-50 sm:h-44"
            >
              {selectedProvider === provider.id && isLoading ? (
                <Icons.spinner className="h-8 w-8 animate-spin text-forest" />
              ) : (
                <Image
                  src={provider.logo}
                  alt={provider.name}
                  width={160}
                  height={60}
                  className="h-20 w-full object-contain p-2 transition-transform group-hover:scale-105"
                />
              )}
            </Button>
          ))}
        </div>

        {isLoading && pendingName && (
          <div role="status" className="mt-4">
            <P className="text-sm md:text-sm text-ink/70">
              Taking you to {pendingName} to finish paying. This usually takes a
              few seconds.
            </P>
          </div>
        )}

        <CalloutBanner
          variant="sand"
          className="mt-8 text-left"
          title="Processing fees differ between providers"
          description={
            <>
              <Strong>Paystack</Strong> charges 1.5% + ₦100 for Nigerian
              payments (₦100 waived below ₦2,500, capped at ₦2,000) and 3.9% +
              ₦100 for international cards or Apple Pay.{" "}
              <Strong>Flutterwave</Strong> charges 2% + 7.5% VAT locally and
              3.8% + 7.5% VAT for international cards
              {resolveFlutterwaveFeeBearer() === "customer"
                ? ", which Flutterwave adds to your total on its checkout page"
                : ""}
              . Our service fee is capped at{" "}
              {formatCurrency(SERVICE_FEE_CAP_NAIRA, "NGN", {
                maximumFractionDigits: 0,
              })}{" "}
              separately from processing fees.
            </>
          }
        />

        <Button
          type="button"
          variant="link"
          onClick={() => router.back()}
          disabled={isLoading}
          className="mt-8 text-ink/60 hover:text-ink"
        >
          Go back
        </Button>
      </div>
    </div>
  );
}
