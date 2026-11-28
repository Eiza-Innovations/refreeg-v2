"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Check, Clock3, CreditCard, Landmark, X } from "lucide-react";
import { Dialog, DialogClose, DialogTitle } from "@/components/ui/dialog";
import { ResponsiveDialogContent } from "@/components/ui/responsive-dialog-content";
import { Button } from "@/components/ui/button";
import { CalloutBanner } from "@/components/ui/callout-banner";
import { P, Small, Span } from "@/components/marketing/Typography";
import { Icons } from "@/components/layout/Icons";
import { getQuickDonateProps } from "@/actions/causes/cause-actions";
import { usePayment } from "@/hooks/use-payment";
import { useValidator } from "@/hooks/use-validator";
import { MIN_DONATION_AMOUNT, giveSchema } from "@/lib/schemas/donation.schema";
import { GIVE_MODAL_PRESETS } from "@/lib/causes/campaign-constants";
import { getMediaUrl, isProxyMediaUrl } from "@/lib/s3/media";
import { calculateProviderFee, calculateServiceFee, cn } from "@/lib/utils";
import { trackFunnelStep } from "@/lib/campaign-analytics/track-funnel";

type QuickDonateProps = NonNullable<
  Awaited<ReturnType<typeof getQuickDonateProps>>
>;
type Provider = "paystack" | "flutterwave";

const PROVIDERS: {
  id: Provider;
  label: string;
  detail: string;
  Icon: typeof CreditCard;
}[] = [
  {
    id: "paystack",
    label: "Card, transfer or USSD",
    detail: "Paystack",
    Icon: CreditCard,
  },
  {
    id: "flutterwave",
    label: "Card or bank transfer",
    detail: "Flutterwave",
    Icon: Landmark,
  },
];

const naira = (n: number) => `₦${n.toLocaleString()}`;
const label =
  "text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/55";

function GiveForm({ props }: { props: QuickDonateProps }) {
  const { initializePayment, isLoading } = usePayment();
  const [form, setForm] = useState({
    preset: 5000 as number | "other",
    other: "",
    provider: "paystack" as Provider,
    name: props.defaultName,
    email: props.defaultEmail,
  });
  const { preset, provider } = form;

  const amount = preset === "other" ? Number(form.other) || 0 : preset;
  const { errors, validate, clearError } = useValidator({
    store: { amount, email: form.email },
    schema: giveSchema,
  });
  const error = errors.amount ?? errors.email;

  const setFormFields = <K extends keyof typeof form>(
    key: K,
    value: (typeof form)[K],
  ) => setForm((current) => ({ ...current, [key]: value }));

  const fees =
    calculateServiceFee(amount) + calculateProviderFee(amount, provider);
  const imageUrl = getMediaUrl(props.causeImage) || "/icons/placeholder.svg";
  const causeHref = `/campaigns/${props.causeSlug || props.causeId}`;
  const isGuest = !props.userId;

  const give = async () => {
    if (!validate()) return;
    try {
      await initializePayment({
        email: form.email.trim(),
        amount,
        causeId: props.causeId,
        id: props.userId || "",
        full_name: form.name.trim() || "Supporter",
        serviceFee: calculateServiceFee(amount),
        paymentProvider: provider,
        // Flutterwave needs its own sub-account; the server creates or looks
        // it up when none is sent. Never send the Paystack one there.
        subaccounts:
          provider === "paystack" && props.subaccount
            ? [{ subaccount: props.subaccount, share: amount * 100 }]
            : [],
        message: "",
        isAnonymous: props.defaultAnonymous,
      });
    } catch {
      // usePayment shows the toast.
    }
  };

  return (
    <div className="rounded-3xl bg-surface p-6 sm:p-7">
      <div className="flex items-start gap-4 border-b border-hairline pb-5">
        <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-cream-muted">
          <Image
            src={imageUrl}
            alt=""
            fill
            sizes="56px"
            className="object-cover"
            unoptimized={isProxyMediaUrl(imageUrl)}
          />
        </div>
        <div className="min-w-0 flex-1">
          <P className="font-semibold leading-snug text-ink md:text-base">
            {props.causeTitle}
          </P>
          <Small className="mt-0.5 block text-[13px] text-ink/55">
            {props.orgName}
            {props.orgVerified ? " · Verified NGO" : ""}
          </Small>
          <Link
            href={causeHref}
            className="mt-1.5 inline-block text-[13px] font-semibold text-blue-accent hover:underline"
          >
            Read about this campaign
          </Link>
        </div>
        <DialogClose
          className="rounded-full p-1 text-ink/60 transition-colors hover:bg-ink/5 hover:text-ink"
          aria-label="Close"
        >
          <X className="h-5 w-5" />
        </DialogClose>
      </div>

      <P className={cn(label, "mt-5 md:text-[13px]")}>Amount</P>
      <div className="mt-3 grid grid-cols-4 gap-2.5">
        {[...GIVE_MODAL_PRESETS, "other" as const].map((value) => (
          <Button
            key={value}
            type="button"
            variant="bare"
            size="bare"
            onClick={() => {
              setFormFields("preset", value);
              clearError("amount");
              clearError("email");
            }}
            className={cn(
              "h-12 rounded-xl border text-[15px] font-semibold transition-colors",
              preset === value
                ? "border-ink bg-ink text-ink-foreground"
                : "border-hairline bg-surface text-ink hover:border-ink/30",
            )}
          >
            {value === "other" ? "Other" : `₦${value / 1000}k`}
          </Button>
        ))}
      </div>
      {preset === "other" && (
        <input
          type="number"
          inputMode="numeric"
          min={MIN_DONATION_AMOUNT}
          autoFocus
          value={form.other}
          onChange={(e) => setFormFields("other", e.target.value)}
          placeholder="Amount in naira"
          aria-label="Amount in naira"
          className="mt-2.5 h-12 w-full rounded-xl border border-hairline bg-bone px-4 text-[15px] text-ink outline-none focus:border-ink/40"
        />
      )}

      {isGuest && (
        <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <input
            value={form.name}
            onChange={(e) => setFormFields("name", e.target.value)}
            placeholder="Your name"
            aria-label="Your name"
            className="h-11 rounded-xl border border-hairline bg-bone px-4 text-sm text-ink outline-none focus:border-ink/40"
          />
          <input
            type="email"
            value={form.email}
            onChange={(e) => setFormFields("email", e.target.value)}
            placeholder="Email for your receipt"
            aria-label="Email for your receipt"
            className="h-11 rounded-xl border border-hairline bg-bone px-4 text-sm text-ink outline-none focus:border-ink/40"
          />
        </div>
      )}

      <P className={cn(label, "mt-5 md:text-[13px]")}>Pay with</P>
      <div className="mt-3 space-y-2.5" role="radiogroup" aria-label="Pay with">
        {PROVIDERS.map(({ id, label: title, detail, Icon }) => {
          const selected = provider === id;
          return (
            <Button
              key={id}
              type="button"
              variant="bare"
              size="bare"
              role="radio"
              aria-checked={selected}
              onClick={() => setFormFields("provider", id)}
              className={cn(
                "flex w-full items-center gap-3.5 rounded-2xl border p-3.5 text-left transition-colors",
                selected
                  ? "border-blue-accent bg-blue-accent/[0.03]"
                  : "border-hairline hover:border-ink/30",
              )}
            >
              <span
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                  selected
                    ? "bg-ink text-ink-foreground"
                    : "bg-bone text-ink/70",
                )}
              >
                <Icon className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <Span className="block font-semibold text-ink">{title}</Span>
                <Small className="block text-[13px] text-ink/55">
                  {detail}
                </Small>
              </span>
              <span
                className={cn(
                  "flex h-6 w-6 items-center justify-center rounded-full border",
                  selected
                    ? "border-blue-accent bg-blue-accent text-white"
                    : "border-hairline",
                )}
              >
                {selected && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
              </span>
            </Button>
          );
        })}
      </div>

      {error && (
        <div role="alert">
          <P className="mt-4 font-medium text-rust md:text-sm">{error}</P>
        </div>
      )}

      <Button
        variant="ink"
        onClick={give}
        disabled={isLoading || amount < MIN_DONATION_AMOUNT}
        className="mt-6 h-14 w-full rounded-2xl text-base font-semibold shadow-[0_10px_24px_-10px_hsl(var(--ink)/0.6)]"
      >
        {isLoading ? (
          <>
            <Icons.spinner className="mr-2 h-4 w-4 animate-spin" />
            Opening payment…
          </>
        ) : (
          `Give ${amount >= MIN_DONATION_AMOUNT ? naira(amount) : ""}`.trim()
        )}
      </Button>
      {amount >= MIN_DONATION_AMOUNT && fees > 0 && (
        <Small className="mt-2 block text-center text-ink/55">
          {naira(amount + fees)} total, including {naira(fees)} in fees
        </Small>
      )}
      <Small className="mt-4 block text-center text-[13px] text-ink/55">
        Your gift goes to {props.orgName}, who post proof of how it&apos;s
        spent.
      </Small>
    </div>
  );
}

export function GiveModal({
  causeId,
  open,
  onOpenChange,
}: {
  causeId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [props, setProps] = useState<QuickDonateProps | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    trackFunnelStep(causeId, "view");
    trackFunnelStep(causeId, "give");
    let cancelled = false;
    setLoading(true);
    getQuickDonateProps(causeId).then((result) => {
      if (!cancelled) {
        setProps(result);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [open, causeId]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent className="max-h-[92vh] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden border-none bg-transparent p-0 shadow-none sm:max-w-[452px] [&>button]:hidden">
        <DialogTitle className="sr-only">Give to this campaign</DialogTitle>
        {loading || !props ? (
          <div
            className="space-y-4 rounded-3xl bg-surface p-7"
            aria-busy="true"
          >
            <div className="h-14 w-2/3 rounded-xl bg-cream-muted" />
            <div className="h-12 w-full rounded-xl bg-cream-muted" />
            <div className="h-28 w-full rounded-xl bg-cream-muted" />
            <div className="h-14 w-full rounded-2xl bg-cream-muted" />
          </div>
        ) : props.paused ? (
          <div className="rounded-3xl bg-surface p-7">
            <CalloutBanner
              variant="gold"
              icon={<Clock3 className="mt-0.5 h-5 w-5 shrink-0" />}
              title="This campaign is paused"
              description="Its owner is updating the campaign details. Donations are on hold until that's reviewed and approved."
            />
          </div>
        ) : (
          <GiveForm props={props} />
        )}
      </ResponsiveDialogContent>
    </Dialog>
  );
}
