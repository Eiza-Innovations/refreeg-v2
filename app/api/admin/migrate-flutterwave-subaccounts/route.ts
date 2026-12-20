import { nigerianPayoutWhere } from "@/lib/payments/payout-country";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import Flutterwave from "@/services/flutterwave";
import { requireAdmin } from "@/lib/auth/admin-auth";
import { provisionFlutterwaveSubaccount } from "@/lib/payments/initialize-helpers";

const MIGRATION_BATCH_LIMIT = 50;

export async function POST() {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json(
      { error: "Admin access required" },
      { status: 403 },
    );
  }

  try {
    const users = await prisma.user.findMany({
      where: {
        flutterwaveSubAccountId: null,
        OR: nigerianPayoutWhere,
        accountNumber: { not: null },
        bankName: { not: null },
      },
      take: MIGRATION_BATCH_LIMIT,
      select: {
        id: true,
        email: true,
        phone: true,
        accountNumber: true,
        bankName: true,
        fullName: true,
        username: true,
        subAccountCode: true,
        flutterwaveSubAccountId: true,
        payoutCountry: true,
      },
    });

    if (users.length === 0) {
      return NextResponse.json({
        message: "No users need migration at this time.",
      });
    }

    const bankCodeCache = new Map<string, string | null>();
    const resolveBankCode = async (bankName: string) => {
      const key = bankName.trim().toLowerCase();
      if (bankCodeCache.has(key)) {
        return bankCodeCache.get(key) ?? null;
      }
      const code = await Flutterwave.getBankCode(bankName);
      bankCodeCache.set(key, code);
      return code;
    };

    const results = [];

    for (const user of users) {
      if (user.flutterwaveSubAccountId) continue;

      const { subaccountId, error } = await provisionFlutterwaveSubaccount(
        user,
        { resolveBankCode },
      );

      if (subaccountId) {
        results.push({
          user_id: user.id,
          status: "Success",
          subaccount_id: subaccountId,
        });
      } else {
        results.push({
          user_id: user.id,
          status: "Failed",
          reason: error || "Unknown API Error",
        });
      }
    }

    return NextResponse.json({
      message: `Processed ${users.length} users`,
      results,
    });
  } catch (error: unknown) {
    console.error("Flutterwave subaccount migration failed:", error);
    return NextResponse.json(
      { error: "Migration script failed" },
      { status: 500 },
    );
  }
}
