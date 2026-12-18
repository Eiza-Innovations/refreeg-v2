import { NextRequest, NextResponse } from "next/server";
import { createDualSubaccounts } from "@/services/payment-provider";
import { normalizeAccountNumber } from "@/services/flutterwave";
import type { ICreateSubaccount } from "@/types";
import type { FlutterwaveApiErrorShape } from "@/types/payment-types";
import { parseJsonObjectBody } from "@/lib/api/response";
import { auth } from "@/lib/auth/auth";
import { prisma } from "@/lib/prisma";
import { createSubaccountSchema } from "@/lib/schemas/bank.schema";
import { getOrganizationGate } from "@/lib/organizations/verification-gate";
import { isForeignPayoutCountry } from "@/lib/payments/payout-country";
import { saveForeignPayoutAccount } from "@/lib/users/foreign-payout";

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: "Unauthorized", success: false },
      { status: 401 },
    );
  }

  try {
    const parsedBody = await parseJsonObjectBody(request);
    if (!parsedBody.ok) {
      return parsedBody.response;
    }

    const validation = createSubaccountSchema.safeParse(parsedBody.data);
    if (!validation.success) {
      return NextResponse.json(
        {
          error:
            validation.error.errors[0]?.message ||
            "Account number, bank code, and business name are required",
          success: false,
        },
        { status: 400 },
      );
    }

    const organization = await getOrganizationGate(session.user.id, "payout");
    if (organization.block) {
      return NextResponse.json(
        { error: organization.block.message, success: false },
        { status: 403 },
      );
    }

    const profile = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        flutterwaveSubAccountId: true,
        accountNumber: true,
        phone: true,
      },
    });

    if (isForeignPayoutCountry(validation.data.country)) {
      const saved = await saveForeignPayoutAccount({
        userId: session.user.id,
        country: validation.data.country!,
        accountNumber: validation.data.account_number,
        accountName: validation.data.business_name,
        bankCode: validation.data.bank_code,
        branchCode: validation.data.branch_code,
        email: session.user.email || undefined,
        mobile: profile?.phone?.trim() || undefined,
      });
      if (saved.error) {
        return NextResponse.json(
          { error: saved.error, success: false },
          { status: 400 },
        );
      }
      return NextResponse.json({
        success: true,
        data: { profile: saved.profile },
      });
    }

    const sameAccount =
      normalizeAccountNumber(profile?.accountNumber) ===
      normalizeAccountNumber(validation.data.account_number);
    const reuseFlutterwaveId =
      profile?.flutterwaveSubAccountId && sameAccount
        ? profile.flutterwaveSubAccountId
        : null;

    const payload: ICreateSubaccount = {
      account_number: validation.data.account_number,
      bank_code: validation.data.bank_code,
      business_name: validation.data.business_name,
      business_mobile:
        validation.data.business_mobile || profile?.phone?.trim() || undefined,
      business_email: session.user.email || undefined,
      percentage_charge: 0,
    };

    const result = await createDualSubaccounts(payload, reuseFlutterwaveId);

    // Clear stale Flutterwave subaccount ID when bank account changed and provisioning failed.
    if (
      profile?.flutterwaveSubAccountId &&
      !sameAccount &&
      !result.flutterwave?.subaccount_id
    ) {
      await prisma.user.update({
        where: { id: session.user.id },
        data: { flutterwaveSubAccountId: null },
      });
    }

    return NextResponse.json({
      success: true,
      data: {
        subaccount_code: result.paystack?.subaccount_code || null,
        account_number:
          result.paystack?.account_number || payload.account_number,
        flutterwave_sub_account_id: result.flutterwave?.subaccount_id || null,
      },
    });
  } catch (error: unknown) {
    console.error("Error creating subaccounts:", error);
    return NextResponse.json(
      {
        error:
          (error as FlutterwaveApiErrorShape).response?.data?.message ||
          "Failed to create subaccount",
        success: false,
      },
      { status: 500 },
    );
  }
}
