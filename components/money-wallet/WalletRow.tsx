import { P, Span } from "@/components/marketing/Typography";
import type { WalletRowProps } from "@/types/money-wallet-types";

export function WalletRow({ label, value }: WalletRowProps) {
  return (
    <P className="flex justify-between">
      {label}
      <Span>{value}</Span>
    </P>
  );
}
