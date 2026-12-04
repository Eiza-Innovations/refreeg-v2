import { NextResponse } from "next/server";
import { signOut } from "@/lib/auth/auth";
import { safeRedirect } from "@/lib/auth/safe-redirect";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const redirectTo =
    safeRedirect(url.searchParams.get("redirect")) || "/auth/signin";

  await signOut({ redirect: false });

  const base = process.env.NEXT_PUBLIC_APP_URL || "https://www.refreeg.com";
  const target = new URL(redirectTo, base);
  if (target.origin !== new URL(base).origin) {
    return NextResponse.redirect(new URL("/auth/signin", base));
  }
  target.searchParams.set("reason", "security-reset");
  return NextResponse.redirect(target);
}
