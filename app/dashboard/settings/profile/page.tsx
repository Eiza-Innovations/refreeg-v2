import { withQuery } from "@/lib/auth/with-query";
import { redirect } from "next/navigation";

export default async function LegacyProfileSettingsRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = Object.fromEntries(
    Object.entries(params).map(([key, value]) => [
      key,
      Array.isArray(value) ? value[0] : value,
    ]),
  );
  redirect(withQuery("/dashboard/profile/edit", query));
}
