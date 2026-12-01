import { NextRequest, NextResponse } from "next/server";
import { initializeTransaction } from "@/services/payment-provider";
import { TransactionData } from "@/types";
import { assertCauseAcceptingDonations } from "@/lib/causes/proof-milestones";
import {
  assertWishlistAcceptingGifts,
  WishlistOwnerSnapshot,
} from "@/lib/wishlist/giving";
import { calculateProviderFee, calculateServiceFee } from "@/lib/utils";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import {
  isFlutterwaveConfigured,
  isPaystackAvailable,
  recordPaystackFailure,
  recordPaystackSuccess,
} from "@/lib/payments/paystack-availability";

const MIN_DONATION_AMOUNT = 100;

const PAYSTACK_UNAVAILABLE_RESPONSE = (fallbackAvailable: boolean) =>
  NextResponse.json(
    {
      success: false,
      error:
        "Paystack is unavailable right now. You can finish this payment with Flutterwave.",
      code: "provider_unavailable",
      fallbackAvailable,
    },
    { status: 503 },
  );

export async function POST(request: NextRequest) {
  try {
    const rateLimited = enforceRateLimit(request, {
      namespace: "payments-initialize",
      limit: 20,
      windowMs: 60_000,
    });
    if (rateLimited) return rateLimited;

    const data: TransactionData = await request.json();

    const provider =
      data.paymentProvider === "flutterwave" ? "flutterwave" : "paystack";
    data.paymentProvider = provider;

    if (provider === "paystack" && !isPaystackAvailable()) {
      return PAYSTACK_UNAVAILABLE_RESPONSE(isFlutterwaveConfigured());
    }

    if (provider === "flutterwave" && !isFlutterwaveConfigured()) {
      return NextResponse.json(
        {
          success: false,
          error: "Flutterwave is not available right now.",
          code: "provider_not_configured",
        },
        { status: 503 },
      );
    }

    if (
      !data.amount ||
      !data.email ||
      (!data.causeId && !data.wishlistItemId)
    ) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 },
      );
    }

    if (data.causeId && data.wishlistItemId) {
      return NextResponse.json(
        { error: "Ambiguous payment target" },
        { status: 400 },
      );
    }

    if (data.wishlistItemId) {
      const { getSessionUser } = await import("@/lib/auth/session-user");
      const sessionUser = await getSessionUser();

      if (!sessionUser) {
        return NextResponse.json(
          {
            success: false,
            error: "Sign in to give to a wishlist.",
            code: "auth_required",
          },
          { status: 401 },
        );
      }

      data.id = sessionUser.id;
    }

    const numAmount = Number(data.amount);

    if (!Number.isFinite(numAmount) || numAmount < MIN_DONATION_AMOUNT) {
      return NextResponse.json(
        { error: `Minimum donation amount is ₦${MIN_DONATION_AMOUNT}` },
        { status: 400 },
      );
    }

    const parsedTip = data.wishlistItemId ? 0 : Number(data.tipAmount ?? 0);

    if (!Number.isFinite(parsedTip) || parsedTip < 0) {
      return NextResponse.json(
        { error: "Invalid tip amount" },
        { status: 400 },
      );
    }

    data.amount = numAmount;
    data.tipAmount = parsedTip;

    let wishlistOwner: WishlistOwnerSnapshot | null = null;

    if (data.wishlistItemId) {
      try {
        const snapshot = await assertWishlistAcceptingGifts(
          data.wishlistItemId,
          Number(data.amount),
        );

        wishlistOwner = snapshot.owner;

        if (data.paymentProvider === "flutterwave") {
          if (snapshot.owner.flutterwaveSubAccountId) {
            data.subaccounts = [
              {
                subaccount: snapshot.owner.flutterwaveSubAccountId,
                share: Number(data.amount) * 100,
              },
            ];
          }
        } else if (snapshot.owner.subAccountCode) {
          data.subaccounts = [
            {
              subaccount: snapshot.owner.subAccountCode,
              share: Number(data.amount) * 100,
            },
          ];
        }
      } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 400 });
      }
    } else {
      try {
        await assertCauseAcceptingDonations(data.causeId as string);
      } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 403 });
      }
    }

    const cookieRef = request.cookies?.get("ref_v1")?.value;

    if (!data.referrer_code && cookieRef) {
      data.referrer_code = cookieRef;
    }

    data.serviceFee = calculateServiceFee(
      Number(data.amount),
      data.paymentProvider as "paystack" | "flutterwave",
    );

    data.providerFee = calculateProviderFee(
      Number(data.amount),
      data.paymentProvider as "paystack" | "flutterwave",
      Number(data.tipAmount || 0),
    );

    if (
      data.paymentProvider === "flutterwave" &&
      (!data.subaccounts || data.subaccounts.length === 0)
    ) {
      try {
        const { prisma } = await import("@/lib/prisma");
        const Flutterwave = (await import("@/services/flutterwave")).default;

        const ownerUser = wishlistOwner
          ? wishlistOwner
          : await (async () => {
              const cause = await prisma.cause.findUnique({
                where: { id: data.causeId },
                select: { userId: true },
              });

              if (!cause?.userId) return null;

              return prisma.user.findUnique({
                where: { id: cause.userId },
                select: {
                  id: true,
                  accountNumber: true,
                  bankName: true,
                  fullName: true,
                  username: true,
                  email: true,
                  subAccountCode: true,
                  flutterwaveSubAccountId: true,
                },
              });
            })();

        if (
          ownerUser &&
          !ownerUser.flutterwaveSubAccountId &&
          ownerUser.subAccountCode &&
          ownerUser.accountNumber &&
          ownerUser.bankName
        ) {
          const bankCode = await Flutterwave.getBankCode(ownerUser.bankName);

          if (bankCode) {
            const isTestMode =
              process.env.FLUTTERWAVE_SECRET_KEY?.includes("TEST");

            let subaccountId: string | null = null;

            try {
              const newSubaccount = await Flutterwave.createSubaccount({
                account_number: isTestMode
                  ? "0690000031"
                  : ownerUser.accountNumber,
                bank_code: isTestMode ? "044" : bankCode,
                business_name:
                  ownerUser.fullName || ownerUser.username || "RefreeG Creator",
                business_email: ownerUser.email || "no-reply@refreeg.com",
              });

              subaccountId = newSubaccount?.subaccount_id || null;
            } catch (createErr: any) {
              const msg =
                createErr.response?.data?.message || createErr.message || "";

              if (
                msg.toLowerCase().includes("already exists") &&
                ownerUser.accountNumber
              ) {
                subaccountId = await Flutterwave.findSubaccountByAccountNumber(
                  ownerUser.accountNumber,
                );
              }
            }

            if (subaccountId) {
              await prisma.user.update({
                where: { id: ownerUser.id },
                data: { flutterwaveSubAccountId: subaccountId },
              });

              data.subaccounts = [
                {
                  subaccount: subaccountId,
                  share: Number(data.amount) * 100,
                },
              ];
            }
          }
        }
      } catch (jitError) {
        console.error("JIT Flutterwave Subaccount Creation Failed:", jitError);
      }
    }

    if (
      data.paymentProvider === "flutterwave" &&
      data._flutterwaveSubAccountId
    ) {
      data.subaccounts = [
        {
          subaccount: data._flutterwaveSubAccountId,
          share: Number(data.amount) * 100,
        },
      ];
    }

    let response;

    try {
      response = await initializeTransaction(data, provider);
    } catch (providerError: any) {
      if (provider === "paystack") {
        recordPaystackFailure();
        console.error("Paystack initialization failed:", providerError);

        return PAYSTACK_UNAVAILABLE_RESPONSE(isFlutterwaveConfigured());
      }

      console.error("Flutterwave initialization failed:", providerError);

      return NextResponse.json(
        {
          success: false,
          error: "Failed to initialize payment",
        },
        { status: 502 },
      );
    }

    if (provider === "paystack") {
      recordPaystackSuccess();
    }

    if (data.wishlistItemId) {
      const donorEmail = data.email;
      import("@/actions/wishlists/wishlist-actions")
        .then(({ createWishlistPaymentIntent }) =>
          createWishlistPaymentIntent(response.reference, {
            itemId: data.wishlistItemId!,
            userId: data.id || null,
            amount: Number(data.amount),
            name: data.full_name || "",
            email: donorEmail,
            isAnonymous: Boolean(data.isAnonymous),
            message: data.message || "",
            paymentProvider: provider,
          }),
        )
        .catch((intentError) => {
          console.error("Wishlist payment intent not recorded:", intentError);
        });
    }

    return NextResponse.json({
      success: true,
      data: response,
    });
  } catch (error: any) {
    console.error("Payment initialization error:", error);

    return NextResponse.json(
      {
        error: error.message || "Failed to initialize payment",
        success: false,
      },
      { status: 500 },
    );
  }
}
