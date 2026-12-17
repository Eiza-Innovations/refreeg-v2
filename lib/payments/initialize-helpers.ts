import type { TransactionData } from "@/types";
import { isForeignPayoutCountry } from "@/lib/payments/payout-country";
import type {
  FlutterwaveApiErrorShape,
  ProvisionFlutterwaveSubaccountOptions,
  ProvisionFlutterwaveSubaccountResult,
  ResolvePayoutSubaccountInput,
} from "@/types/payment-types";
import type { WishlistOwnerSnapshot } from "@/types/wishlist-types";

export function toSubaccountEntries(
  subaccount: string,
  amountNaira: number,
): NonNullable<TransactionData["subaccounts"]> {
  return [{ subaccount, share: amountNaira * 100 }];
}

function getAllowedCallbackOrigins(): {
  allowedOrigins: Set<string>;
  primaryBase: string;
} {
  const envCandidates = [
    process.env.NEXT_PUBLIC_BASE_URL,
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.NEXT_PUBLIC_SITE_URL,
  ];
  const isProd = process.env.NODE_ENV === "production";
  const allowedOrigins = new Set<string>();
  let primaryBase = isProd ? "https://refreeg.com" : "http://localhost:3000";
  let hasPrimaryBase = false;

  for (const candidate of envCandidates) {
    if (!candidate) continue;
    try {
      const normalized = /^https?:\/\//i.test(candidate)
        ? candidate
        : `https://${candidate}`;
      const origin = new URL(normalized).origin;
      allowedOrigins.add(origin);
      if (!hasPrimaryBase) {
        primaryBase = origin;
        hasPrimaryBase = true;
      }
    } catch {
      // Ignore malformed env origin entries.
    }
  }

  if (!isProd) {
    allowedOrigins.add("http://localhost:3000");
  }

  return { allowedOrigins, primaryBase };
}

export function normalizeCallbackUrl(
  rawUrl: unknown,
): string | null | undefined {
  if (rawUrl === undefined || rawUrl === null || rawUrl === "") {
    return undefined;
  }
  if (typeof rawUrl !== "string") {
    return null;
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;

  const { allowedOrigins, primaryBase } = getAllowedCallbackOrigins();

  if (
    trimmed.startsWith("/") &&
    !trimmed.startsWith("//") &&
    !trimmed.startsWith("/\\")
  ) {
    return `${primaryBase}${trimmed}`;
  }

  try {
    const parsed = new URL(trimmed);
    const isRefreegHost =
      parsed.protocol === "https:" &&
      (parsed.hostname === "refreeg.com" ||
        parsed.hostname.endsWith(".refreeg.com"));
    if (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      (allowedOrigins.has(parsed.origin) || isRefreegHost)
    ) {
      return parsed.toString();
    }
  } catch {
    return null;
  }

  return null;
}

export function isAllowedPlan(plan: unknown): boolean {
  if (plan === undefined || plan === null || plan === "") {
    return true;
  }
  if (typeof plan !== "string") {
    return false;
  }
  const allowedPlans = [
    process.env.NEXT_PUBLIC_PAYSTACK_PLAN_ID_MONTHLY,
    process.env.NEXT_PUBLIC_PAYSTACK_PLAN_ID_WEEKLY,
  ].filter((value): value is string => Boolean(value));

  return allowedPlans.includes(plan);
}

export async function provisionFlutterwaveSubaccount(
  ownerUser: WishlistOwnerSnapshot,
  options: ProvisionFlutterwaveSubaccountOptions = {},
): Promise<ProvisionFlutterwaveSubaccountResult> {
  if (!ownerUser.accountNumber || !ownerUser.bankName) {
    return {
      subaccountId: null,
      error: "Missing account number or bank name",
    };
  }

  // Foreign subaccounts need a branch code, so they are only created at save time.
  if (isForeignPayoutCountry(ownerUser.payoutCountry)) {
    return {
      subaccountId: null,
      error: "Payout account outside Nigeria must be saved again in settings",
    };
  }

  const Flutterwave = (await import("@/services/flutterwave")).default;
  const resolveBankCode =
    options.resolveBankCode ??
    ((name: string) => Flutterwave.getBankCode(name));
  const bankCode = await resolveBankCode(ownerUser.bankName);
  if (!bankCode) {
    console.error("Flutterwave subaccount skipped: bank code not found", {
      userId: ownerUser.id,
      bankName: ownerUser.bankName,
    });
    return {
      subaccountId: null,
      error: `Bank name '${ownerUser.bankName}' not found in Flutterwave list`,
    };
  }

  const isTestMode = process.env.FLUTTERWAVE_SECRET_KEY?.includes("TEST");

  try {
    const created = await Flutterwave.createSubaccount({
      account_number: isTestMode ? "0690000031" : ownerUser.accountNumber,
      bank_code: isTestMode ? "044" : bankCode,
      business_name:
        ownerUser.fullName || ownerUser.username || "RefreeG Creator",
      business_email: ownerUser.email || "no-reply@refreeg.com",
      business_mobile: ownerUser.phone || undefined,
    });
    const subaccountId = created?.subaccount_id?.trim() || null;

    if (!subaccountId) {
      return {
        subaccountId: null,
        error:
          "Flutterwave did not return a subaccount_id (possibly invalid account number)",
      };
    }

    const { prisma } = await import("@/lib/prisma");
    await prisma.user.update({
      where: { id: ownerUser.id },
      data: { flutterwaveSubAccountId: subaccountId },
    });

    return { subaccountId };
  } catch (createErr: unknown) {
    const err = createErr as FlutterwaveApiErrorShape;
    const reason = String(
      err.response?.data?.message || err.message || "Unknown API Error",
    );
    console.error("Flutterwave subaccount creation error:", {
      userId: ownerUser.id,
      reason: err.response?.data ?? reason,
    });
    return { subaccountId: null, error: reason };
  }
}

export async function loadOwnerUser(
  causeId: string | undefined,
  wishlistOwner: WishlistOwnerSnapshot | null,
): Promise<WishlistOwnerSnapshot | null> {
  if (wishlistOwner) return wishlistOwner;
  if (!causeId) return null;

  const { prisma } = await import("@/lib/prisma");
  const cause = await prisma.cause.findUnique({
    where: { id: causeId },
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
      phone: true,
      subAccountCode: true,
      flutterwaveSubAccountId: true,
      payoutCountry: true,
    },
  });
}

export async function resolvePayoutSubaccount(
  params: ResolvePayoutSubaccountInput,
): Promise<TransactionData["subaccounts"]> {
  const ownerUser =
    params.ownerUser !== undefined
      ? params.ownerUser
      : await loadOwnerUser(params.causeId, params.wishlistOwner);
  if (!ownerUser) return [];

  if (params.provider === "paystack") {
    return ownerUser.subAccountCode
      ? toSubaccountEntries(ownerUser.subAccountCode, params.amountNaira)
      : [];
  }

  if (ownerUser.flutterwaveSubAccountId) {
    return toSubaccountEntries(
      ownerUser.flutterwaveSubAccountId,
      params.amountNaira,
    );
  }

  try {
    const { subaccountId } = await provisionFlutterwaveSubaccount(ownerUser);
    return subaccountId
      ? toSubaccountEntries(subaccountId, params.amountNaira)
      : [];
  } catch (jitError) {
    console.error("JIT Flutterwave Subaccount Creation Failed:", jitError);
    return [];
  }
}
