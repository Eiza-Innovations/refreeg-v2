import { NextRequest, NextResponse } from "next/server";
import Flutterwave from "@/services/flutterwave";
import { auth } from "@/lib/auth/auth";

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: "Unauthorized", success: false },
      { status: 401 },
    );
  }

  const bankId = request.nextUrl.searchParams.get("bankId") || "";
  if (!/^\d{1,10}$/.test(bankId)) {
    return NextResponse.json(
      { error: "A valid bank is required", success: false },
      { status: 400 },
    );
  }

  try {
    const branches = await Flutterwave.listBankBranches(bankId);
    return NextResponse.json({ success: true, data: branches });
  } catch (error: unknown) {
    console.error("Error fetching bank branches:", error);
    return NextResponse.json(
      { error: "Failed to fetch bank branches", success: false },
      { status: 502 },
    );
  }
}
