"use client";

import { useRouter } from "nextjs-toploader/app";
import { usePaymentProviderSelect } from "@/hooks/use-payment";
import { Icons } from "@/components/layout/Icons";
import { Button } from "@/components/ui/button";
import { CalloutBanner } from "@/components/ui/callout-banner";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Heading, P } from "@/components/marketing/Typography";
import { calculateProviderFee } from "@/lib/utils";
import Image from "next/image";
import type { PaymentProviderType } from "@/types";

export default function PaymentProviderSelectPage() {
  const router = useRouter();
  const { txData, total, selectedProvider, isLoading, handleSelectProvider } =
    usePaymentProviderSelect();

  if (!txData) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream">
        <Icons.spinner className="h-8 w-8 animate-spin text-ink/40" />
      </div>
    );
  }

  const providers: { id: PaymentProviderType; name: string; logo: string }[] = [
    { id: "paystack", name: "Paystack", logo: "/paystack.png" },
    { id: "flutterwave", name: "Flutterwave", logo: "/flutterwave.png" },
  ];
  const pendingName = providers.find((p) => p.id === selectedProvider)?.name;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-cream px-4 py-10">
      <div className="w-full max-w-2xl text-center">
        <Eyebrow>Choose payment method</Eyebrow>
        <Heading
          as="p"
          className="mt-3 text-4xl font-medium text-ink sm:text-5xl"
        >
          ₦{total.toLocaleString()}
        </Heading>
        <P className="mt-2 text-sm md:text-sm text-ink/70">
          Pick how you&apos;d like to complete this donation.
        </P>

        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {providers.map((provider) => (
            <Button
              key={provider.id}
              type="button"
              variant="bare"
              size="bare"
              onClick={() => handleSelectProvider(provider.id)}
              disabled={isLoading}
              aria-label={`Pay with ${provider.name}`}
              className="group flex h-32 items-center justify-center rounded-xl border border-hairline bg-surface p-4 shadow-subtle transition-colors hover:border-forest hover:shadow-card focus:outline-none focus-visible:ring-2 focus-visible:ring-forest/40 focus-visible:ring-offset-2 focus-visible:ring-offset-cream disabled:opacity-50 sm:h-40"
            >
              {selectedProvider === provider.id && isLoading ? (
                <Icons.spinner className="h-8 w-8 animate-spin text-forest" />
              ) : (
                <Image
                  src={provider.logo}
                  alt={provider.name}
                  width={160}
                  height={60}
                  className="h-full w-full object-contain p-2 transition-transform group-hover:scale-105"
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

        {calculateProviderFee(txData.amount, "flutterwave") > 2000 && (
          <CalloutBanner
            variant="sand"
            className="mt-8 text-left"
            title="Processing fees differ on large donations"
            description={
              <>
                <strong>Paystack</strong> caps its processing fee at ₦2,000.{" "}
                <strong>Flutterwave</strong> charges a flat 1.4% with no upper
                limit.
              </>
            }
          />
        )}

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
