import { redirect } from "next/navigation";

export default function LegacyBankSettingsPage() {
  redirect("/dashboard/payouts");
}
