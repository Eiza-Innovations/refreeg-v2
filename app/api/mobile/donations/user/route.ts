import { NextRequest } from "next/server";
import {
  apiError,
  apiPaginated,
  handleCorsPreflight,
} from "@/lib/api/response";
import { parsePagination } from "@/lib/api/pagination";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import { prisma } from "@/lib/prisma";
import {
  cryptoGivingSummary,
  listCryptoDonationsForUser,
} from "@/lib/donations/crypto-donations";
import { resolvePublicDisplayName } from "@/lib/users/display-name";

export async function OPTIONS() {
  return handleCorsPreflight();
}

export async function GET(request: NextRequest) {
  const { user, errorResponse } = await authenticateMobileRequest(request);
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const { limit, offset } = parsePagination(searchParams);

    // Fiat and crypto are separate tables: take the newest offset+limit from
    // each, merge, then slice.
    const [fiat, fiatTotal, crypto, cryptoSummary] = await Promise.all([
      prisma.donation.findMany({
        where: { email: user!.email },
        orderBy: { createdAt: "desc" },
        take: offset + limit,
        include: {
          cause: {
            select: {
              title: true,
              image: true,
            },
          },
        },
      }),
      prisma.donation.count({
        where: { email: user!.email },
      }),
      listCryptoDonationsForUser(user!.id, undefined, offset + limit),
      cryptoGivingSummary(user!.id),
    ]);

    const cryptoRows = crypto.map((row) => {
      const anonymous = row.user?.donationPreference === "anonymous";
      return {
        id: row.id,
        causeId: row.cause_id,
        userId: user!.id,
        amount: Number(row.amount_in_naira),
        tip_amount: 0,
        name: anonymous ? "Anonymous" : resolvePublicDisplayName(row.user),
        email: user!.email,
        message: null,
        is_anonymous: anonymous,
        status: "completed",
        payment_provider: "crypto",
        createdAt: row.created_at,
        cause: { title: row.cause.title, image: row.cause.image },
      };
    });

    const donations = [...fiat, ...cryptoRows]
      .sort(
        (a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0),
      )
      .slice(offset, offset + limit);

    return apiPaginated(
      donations,
      fiatTotal + cryptoSummary.count,
      limit,
      offset,
    );
  } catch (error: any) {
    console.error("Mobile API Get User Donations Error:", error);
    return apiError("Internal server error", 500);
  }
}
