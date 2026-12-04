import { formatNaira } from "@/components/giving/format";
import { WISHLIST_CONTRIBUTION_MIN } from "@/lib/schemas/wishlist.schema";
import { itemRemaining, otherRemaining } from "@/lib/wishlist/remaining";
import { wishlistPublicPath } from "@/lib/wishlist/slug";
import type { WishlistItem } from "@/types";
import { withQuery } from "@/lib/auth/with-query";

export type PaymentProvider = "paystack" | "flutterwave";

export const CONTRIBUTE_PRESETS = [1000, 2500, 5000, 10000] as const;

export const CONTRIBUTE_LABEL_CLASS =
  "text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/55";

export interface ContributeFormState {
  preset: number | "other";
  other: string;
  provider: PaymentProvider;
  name: string;
  email: string;
  message: string;
  isAnonymous: boolean;
}

export function initialAmountState(initialAmount?: number) {
  if (
    initialAmount &&
    (CONTRIBUTE_PRESETS as readonly number[]).includes(initialAmount)
  ) {
    return { preset: initialAmount as number | "other", other: "" };
  }
  if (initialAmount && initialAmount > 0) {
    return { preset: "other" as const, other: String(initialAmount) };
  }
  return { preset: 2500 as number | "other", other: "" };
}

export function resolveAmount(
  form: Pick<ContributeFormState, "preset" | "other">,
) {
  return form.preset === "other" ? Number(form.other) || 0 : form.preset;
}

export function formatPresetLabel(value: number | "other") {
  if (value === "other") return "Other";
  if (value >= 1000) return `₦${value / 1000}k`;
  return `₦${value}`;
}

export interface OverfundState {
  remaining: number;
  otherRoom: number;
  itemAlreadyFunded: boolean;
  totalCapacity: number;
  overfundBlocked: boolean;
  capMessage: string | null;
  splitNotice: string | null;
}

export function computeOverfundState(args: {
  item: WishlistItem;
  items: WishlistItem[];
  amount: number;
}): OverfundState {
  const { item, items, amount } = args;
  const remaining = itemRemaining(item);
  const otherRoom = otherRemaining(items, item.id);
  const itemAlreadyFunded = Boolean(item.funded_at) || remaining <= 0;
  const totalCapacity = remaining + otherRoom;
  const overfundBlocked = itemAlreadyFunded || amount > totalCapacity;

  const capMessage = itemAlreadyFunded
    ? "This item is fully funded, kindly pick another"
    : overfundBlocked
      ? otherRoom === 0
        ? `Only ${formatNaira(remaining)} can be given.`
        : `Only ${formatNaira(totalCapacity)} can be given to this wishlist right now.`
      : null;

  const splitNotice =
    !overfundBlocked && amount > remaining
      ? `${formatNaira(remaining)} goes to this item, ${formatNaira(amount - remaining)} goes to other items on this wishlist.`
      : null;

  return {
    remaining,
    otherRoom,
    itemAlreadyFunded,
    totalCapacity,
    overfundBlocked,
    capMessage,
    splitNotice,
  };
}

export function resolveGiverName(
  form: ContributeFormState,
  viewerName?: string,
) {
  const name = (viewerName ?? form.name).trim();
  if (form.isAnonymous || !name) return "Anonymous";
  return name;
}

export function buildSignInHref(args: {
  ownerUsername: string;
  slug: string;
  itemId: string;
  amount: number;
}) {
  const backPath = wishlistPublicPath({
    ownerUsername: args.ownerUsername,
    slug: args.slug,
  });
  const params = new URLSearchParams({ item: args.itemId });
  if (args.amount >= WISHLIST_CONTRIBUTION_MIN) {
    params.set("amount", String(args.amount));
  }
  return withQuery("/auth/signin", {
    redirect: `${backPath}?${params.toString()}`,
  });
}

export function buildReceivedCallbackUrl(
  origin: string,
  ownerUsername: string,
  slug: string,
) {
  return `${origin}${wishlistPublicPath({ ownerUsername, slug })}/received`;
}
