import { NextRequest } from "next/server";
import {
  apiSuccess,
  apiError,
  handleCorsPreflight,
  parseJsonObjectBody,
} from "@/lib/api/response";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import { prisma } from "@/lib/prisma";
import { mobileBankDetailsSchema } from "@/lib/schemas/bank.schema";
import {
  BankValidationError,
  updateBankDetailsCore,
} from "@/lib/users/profile-core";
import { OrganizationBlockedError } from "@/lib/organizations/blocked-error";

export async function OPTIONS() {
  return handleCorsPreflight();
}

export async function GET(request: NextRequest) {
  const { user, errorResponse } = await authenticateMobileRequest(request);
  if (errorResponse) return errorResponse;

  try {
    const bankDetails = await prisma.user.findUnique({
      where: { id: user!.id },
      select: {
        accountNumber: true,
        bankName: true,
        accountName: true,
        subAccountCode: true,
      },
    });
    const hasBank = Boolean(
      bankDetails?.accountNumber && bankDetails?.bankName,
    );

    return apiSuccess({
      hasBankDetails: hasBank,
      accountNumber: bankDetails?.accountNumber ?? null,
      bankName: bankDetails?.bankName ?? null,
      accountName: bankDetails?.accountName ?? null,
      subAccountCode: bankDetails?.subAccountCode ?? null,
    });
  } catch (error: unknown) {
    console.error("Mobile API Check Bank Details Error:", error);
    return apiError("Internal server error", 500);
  }
}

export async function PUT(request: NextRequest) {
  const { user, errorResponse } = await authenticateMobileRequest(request);
  if (errorResponse) return errorResponse;

  try {
    const bodyResult = await parseJsonObjectBody(request);
    if (!bodyResult.ok) return bodyResult.response;

    const parsed = mobileBankDetailsSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return apiError(
        parsed.error.issues[0]?.message ?? "Invalid bank details",
        400,
      );
    }

    const bankData = {
      accountNumber: parsed.data.accountNumber,
      bankName: parsed.data.bankName,
      accountName: parsed.data.accountName,
    };

    const updatedProfile = await updateBankDetailsCore(user!.id, bankData);

    try {
      const { sendMail } = await import("@/services/mail");
      sendMail({
        to: user!.email,
        subject: "Did You Just Add a Bank Account to RefreeG? 🏦",
        templateName: "bank-account-added",
        context: {
          bankName: bankData.bankName,
          accountNumber: bankData.accountNumber,
          accountName: bankData.accountName,
          userName: user!.fullName || "Refreegerian",
          currentYear: new Date().getFullYear(),
        },
      }).catch((err) => console.error("Mobile bank email error:", err));

      const { createNotification } =
        await import("@/lib/notifications/notification-service");
      createNotification({
        userId: user!.id,
        title: "Payout Bank Account Updated 🏦",
        message: `Your payout bank account (${bankData.bankName} • ${bankData.accountNumber}) was saved to your RefreeG profile.`,
        type: "general",
      }).catch((err) => console.error("Mobile bank notification error:", err));
    } catch (sideEffectError: unknown) {
      console.error("Mobile bank side-effect error:", sideEffectError);
    }

    return apiSuccess({
      hasBankDetails: true,
      accountNumber: updatedProfile.account_number ?? bankData.accountNumber,
      bankName: updatedProfile.bank_name ?? bankData.bankName,
      accountName: updatedProfile.account_name ?? bankData.accountName,
      subAccountCode: updatedProfile.sub_account_code ?? null,
    });
  } catch (error: unknown) {
    if (error instanceof OrganizationBlockedError) {
      return apiError(error.message, 403);
    }
    if (error instanceof BankValidationError) {
      return apiError(error.message, 400);
    }
    console.error("Mobile API Update Bank Details Error:", error);
    return apiError("Internal server error", 500);
  }
}
