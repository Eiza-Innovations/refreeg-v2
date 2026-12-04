import { notFound, redirect } from "next/navigation";
import { openShortLink } from "@/lib/short-links";

export default async function ShortUrlRedirect({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const path = await openShortLink(code);
  if (!path) notFound();
  redirect(path);
}
