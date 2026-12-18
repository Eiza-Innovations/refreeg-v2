import "server-only";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import type { CreateSubscriptionData } from "@/types/donation-types";

export async function createSubscription(data: CreateSubscriptionData) {
  try {
    const subscription = await prisma.subscriptions.create({
      data: {
        user_id: data.user_id || null,
        cause_id: data.cause_id,
        paystack_subscription_code: data.paystack_subscription_code,
        paystack_email_token: data.paystack_email_token,
        amount: data.amount,
        interval: data.interval,
        status: data.status || "active",
      },
    });

    revalidatePath("/dashboard/subscriptions");
    return subscription;
  } catch (error) {
    console.error("Error creating subscription:", error);
    throw new Error("Failed to create subscription record");
  }
}
