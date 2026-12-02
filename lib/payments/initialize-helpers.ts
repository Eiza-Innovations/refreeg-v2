import type { PaymentProviderType, TransactionData } from "@/types";
import type { WishlistOwnerSnapshot } from "@/lib/wishlist/giving";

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

  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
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

type PayoutOwnerRecord = WishlistOwnerSnapshot;

async function createFlutterwaveSubaccountForOwner(
  ownerUser: PayoutOwnerRecord,
): Promise<string | null> {
  if (!ownerUser.accountNumber || !ownerUser.bankName) {
    return null;
  }

  const Flutterwave = (await import("@/services/flutterwave")).default;
  const bankCode = await Flutterwave.getBankCode(ownerUser.bankName);
  if (!bankCode) return null;

  const isTestMode = process.env.FLUTTERWAVE_SECRET_KEY?.includes("TEST");
  let subaccountId: string | null = null;

  try {
    const created = await Flutterwave.createSubaccount({
      account_number: isTestMode ? "0690000031" : ownerUser.accountNumber,
      bank_code: isTestMode ? "044" : bankCode,
      business_name:
        ownerUser.fullName || ownerUser.username || "RefreeG Creator",
      business_email: ownerUser.email || "no-reply@refreeg.com",
    });
    subaccountId = created?.subaccount_id || null;
  } catch (createErr: unknown) {
    const err = createErr as {
      response?: { data?: { message?: string } };
      message?: string;
    };
    const msg = err.response?.data?.message || err.message || "";
    if (msg.toLowerCase().includes("already exists")) {
      subaccountId = await Flutterwave.findSubaccountByAccountNumber(
        ownerUser.accountNumber,
      );
    }
  }

  if (!subaccountId) return null;

  const { prisma } = await import("@/lib/prisma");
  await prisma.user.update({
    where: { id: ownerUser.id },
    data: { flutterwaveSubAccountId: subaccountId },
  });

  return subaccountId;
}

async function loadOwnerUser(
  causeId: string | undefined,
  wishlistOwner: WishlistOwnerSnapshot | null,
): Promise<PayoutOwnerRecord | null> {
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
      subAccountCode: true,
      flutterwaveSubAccountId: true,
    },
  });
}

export async function resolvePayoutSubaccount(params: {
  provider: PaymentProviderType;
  amountNaira: number;
  causeId?: string;
  wishlistOwner: WishlistOwnerSnapshot | null;
}): Promise<TransactionData["subaccounts"]> {
  const ownerUser = await loadOwnerUser(params.causeId, params.wishlistOwner);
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

  if (!ownerUser.subAccountCode) {
    return [];
  }

  try {
    const subaccountId = await createFlutterwaveSubaccountForOwner(ownerUser);
    return subaccountId
      ? toSubaccountEntries(subaccountId, params.amountNaira)
      : [];
  } catch (jitError) {
    console.error("JIT Flutterwave Subaccount Creation Failed:", jitError);
    return [];
  }
}
