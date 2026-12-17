import { NextRequest, NextResponse } from "next/server";
import { listBanks } from "@/services/payment-provider";
import Flutterwave from "@/services/flutterwave";
import { payoutCountryOptions } from "@/lib/options/payout-country.options";
import { isForeignPayoutCountry } from "@/lib/payments/payout-country";
import type { PaymentProviderType } from "@/types";

export async function GET(request: NextRequest) {
  try {
    const provider = request.nextUrl.searchParams.get(
      "provider",
    ) as PaymentProviderType | null;
    const country = request.nextUrl.searchParams.get("country");
    const isAbroad =
      isForeignPayoutCountry(country) &&
      payoutCountryOptions.some((c) => c.value === country);
    const banks = isAbroad
      ? await Flutterwave.listBanks(country!)
      : await listBanks(provider || undefined);

    // Flutterwave failures come back as an empty list, so say so.
    if (isAbroad && banks.length === 0) {
      return NextResponse.json(
        {
          error: "Flutterwave returned no banks for this country",
          success: false,
        },
        { status: 502 },
      );
    }

    return NextResponse.json({
      success: true,
      data: banks,
    });
  } catch (error: any) {
    console.error("Error fetching banks:", error);
    return NextResponse.json(
      {
        error: error.message || "Failed to fetch banks list",
        success: false,
      },
      { status: 500 },
    );
  }
}
