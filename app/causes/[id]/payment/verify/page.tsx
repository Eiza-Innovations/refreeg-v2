import { redirect } from "next/navigation";
import { toQueryString } from "@/lib/causes/slug";

export default async function LegacyPaymentVerifyRedirect({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  redirect(`/campaigns/${id}/payment/verify${toQueryString(query)}`);
}
