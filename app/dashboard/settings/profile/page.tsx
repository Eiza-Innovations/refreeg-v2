import { redirect } from "next/navigation";

export default async function LegacyProfileSettingsRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string") {
      query.set(key, value);
    } else if (Array.isArray(value) && value[0] !== undefined) {
      query.set(key, value[0]);
    }
  }

  redirect(
    query.size > 0
      ? `/dashboard/profile/edit?${query.toString()}`
      : "/dashboard/profile/edit",
  );
}
