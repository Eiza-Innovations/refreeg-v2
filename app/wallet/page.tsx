import Link from "next/link";
import { redirect } from "next/navigation";
import { Wallet } from "lucide-react";
import { ComingSoonPage } from "@/components/app-shell/coming-soon-page";
import { Button } from "@/components/ui/button";
import { WalletView } from "@/components/money-wallet/WalletView";
import { auth } from "@/lib/auth/auth";
import { isMoneyWalletEnabled } from "@/lib/money-wallet/config";
import { getWalletSummary } from "@/lib/money-wallet/get-wallet";
import { releaseSettledDonations } from "@/lib/money-wallet/release";
import { reconcileWithdrawals } from "@/lib/money-wallet/settle-withdrawal";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Wallet",
  description: "Your campaign funds, withdrawals and payout account.",
};

export default async function WalletPage() {
  if (isMoneyWalletEnabled) {
    const session = await auth();
    if (!session?.user?.id) redirect("/auth/signin");

    await reconcileWithdrawals(session.user.id);
    await releaseSettledDonations(session.user.id);

    return <WalletView wallet={await getWalletSummary(session.user.id)} />;
  }

  return (
    <ComingSoonPage
      title="Wallet"
      description="Your points, balances, and payout details in one place."
      icon={Wallet}
      emptyStateDescription="Wallet is on its way. In the meantime, manage your payout details from Settings."
      action={
        <Button asChild variant="ink" className="rounded-xl">
          <Link href="/dashboard/payouts">Manage payout details</Link>
        </Button>
      }
    />
  );
}
