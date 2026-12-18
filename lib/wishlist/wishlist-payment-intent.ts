import { prisma } from "@/lib/prisma";
import type { WishlistPaymentIntentInput } from "@/types/wishlist-types";

export async function createWishlistPaymentIntentCore(
  reference: string,
  input: WishlistPaymentIntentInput,
  options: { throwOnError?: boolean } = {},
): Promise<void> {
  try {
    await prisma.wishlist_contributions.create({
      data: {
        item_id: input.itemId,
        ...(input.userId ? { user_id: input.userId } : {}),
        amount: input.amount,
        name: input.name || null,
        email: input.email,
        message: input.message || null,
        is_anonymous: input.isAnonymous,
        status: "pending",
        paystack_reference: reference,
        payment_provider: input.paymentProvider,
        ...(input.quote
          ? {
              wishlist_id: input.quote.wishlistId,
              owner_user_id: input.quote.ownerUserId,
              creator_net: input.quote.creatorNet,
              commission: input.quote.commission,
              service_fee: input.quote.serviceFee,
              quoted_processor_fee: input.quote.quotedProcessorFee,
              total_charged: input.quote.totalCharged,
              pricing_version: input.quote.pricingVersion,
              destination_snapshot: input.quote.destinationSnapshot,
            }
          : {}),
      },
    });
  } catch (error: unknown) {
    if ((error as { code?: string })?.code === "P2002") return;
    console.error("Wishlist payment intent not recorded:", error);
    if (options.throwOnError) throw error;
  }
}
