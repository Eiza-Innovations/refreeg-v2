import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/api/rate-limit";
import { recordCauseShare } from "@/lib/causes/record-cause-share";
import { isUuid } from "@/lib/uuid";

/** Anonymous share counter: validated and rate limited per client. */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { limited } = checkRateLimit(request, {
    namespace: "causes_share",
    limit: 10,
    windowMs: 60_000,
  });
  if (limited) {
    return NextResponse.json(
      { error: "Too many shares. Please try again shortly." },
      { status: 429 },
    );
  }

  const { id } = await params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Invalid campaign." }, { status: 400 });
  }

  try {
    await recordCauseShare(id);
  } catch {
    return NextResponse.json(
      { error: "Could not record this share." },
      { status: 500 },
    );
  }
  return new NextResponse(null, { status: 204 });
}
