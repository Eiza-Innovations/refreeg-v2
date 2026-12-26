import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Fee Policy - RefreeG",
  description:
    "Every fee on RefreeG, up front: what givers pay, what creators receive, and how payouts work.",
};

const processingFees = [
  {
    provider: "Paystack",
    detail:
      "1.5% of the payment, plus a ₦100 flat fee on payments of ₦2,500 or more (the flat fee is waived below ₦2,500). Capped at ₦2,000 per transaction.",
  },
  {
    provider: "Flutterwave",
    detail:
      "1.4% of the payment (the amount is adjusted so the net lands whole). This fee is not capped.",
  },
  {
    provider: "Breet (USDT on Solana)",
    detail:
      "Crypto conversion and settlement charges are estimated at checkout and included in the total amount the giver is asked to send.",
  },
];

const rows: { title: string; body: string[] }[] = [
  {
    title: "What giving costs",
    body: [
      "For Naira donations, you pay the amount you choose to give, plus a platform service fee and a payment processing fee charged by the payment provider (Paystack or Flutterwave). Both fees are calculated in Naira and shown, with your total, before you confirm. The total updates if you switch between Paystack and Flutterwave. Crypto donations follow the separate fee model below.",
      "Guest giving works the same way: you do not need an account, and the receipt goes to the email you enter.",
    ],
  },
  {
    title: "Platform service fee",
    body: [
      "For Naira donations, RefreeG charges a platform service fee of 2% of the donation. It is capped at ₦10,000 per donation.",
      "The ₦10,000 cap applies only to the platform service fee. Payment processing fees are calculated separately, so combined fees may exceed ₦10,000.",
      "Any change to the service fee is published on this page before it takes effect and applies going forward, never retroactively.",
    ],
  },
  {
    title: "Payment processing fees (charged by providers)",
    body: [
      "The provider fee breakdown below lists the processing charges separately from RefreeG’s fees.",
    ],
  },
  {
    title: "RefreeG Wallet withdrawal fee (5%)",
    body: [
      "Naira donations paid through Paystack to a campaign are credited to the creator's RefreeG Wallet. Each withdrawal from the wallet carries a 5% fee, deducted from the amount withdrawn. It is separate from the platform service fee and the payment processing fee that givers pay.",
      "For example, withdrawing ₦10,000 takes ₦10,000 from the wallet and sends ₦9,500 to the creator's bank account. RefreeG covers the provider's transfer fee out of its ₦500.",
      "A failed or reversed withdrawal costs nothing: the full amount, including the fee, returns to the wallet.",
    ],
  },
  {
    title: "Cryptocurrency donations (USDT)",
    body: [
      "RefreeG accepts USDT on the Solana network through Breet. RefreeG requires a minimum donation of 15 USDT to account for crypto processing and settlement costs.",
      "Crypto donations use a separate pricing model. The giver sees their selected donation amount, estimated charges (including the platform charge and applicable provider charges), and total USDT to send before making payment. The 2% Naira service fee and its ₦10,000 cap do not apply to crypto donations.",
      "Breet converts eligible deposits to Naira at its applicable rate when processing the transaction. Rates may change before processing. Your sending wallet or exchange may charge additional network or withdrawal fees. Applicable withdrawal charges are included in the checkout estimate when deducted from the payout.",
      "Estimated charges are added to the amount requested from the giver to help preserve the organizer’s proceeds. The final bank payment can differ due to conversion rates, rounding, provider charges or additional resolution costs. A received donation is not a guarantee of a completed bank payout.",
      "Send only USDT on the Solana network to the displayed address. Blockchain transfers are generally irreversible. Sending an unsupported asset, using the wrong network or sending below the minimum may delay processing or result in loss of funds.",
    ],
  },
  {
    title: "Wishlist gifts",
    body: [
      "Gifts to wishlist items follow the same checkout model: the giver pays the gift amount plus the platform service fee and the provider's processing fee, with the same ₦10,000 platform service fee cap and separate processing fees. Wishlist gifts additionally carry a 5% commission deducted from what the creator raises, explained in the next section.",
      "Wishlist owners without verified payout details can collect up to ₦500,000 in total gifts; completing verification in settings lifts the cap automatically.",
    ],
  },
  {
    title: "Wishlist commission (5%)",
    body: [
      "Wishlist items carry a 5% commission that RefreeG deducts from the amount the creator raises through their wishlist. It is separate from the 2% platform service fee and from the payment provider's processing fee, and it applies to wishlists only, not to campaign or petition donations. Givers always pay the item price: the commission comes out of the creator's payout, and it is disclosed to the creator when an item is created or edited.",
      "When a creator sets an item price, gifts are collected toward that price and the creator receives 95% of what is raised. For example, a ₦10,000 item that is fully funded raises ₦10,000: the creator receives ₦9,500 and the ₦500 commission is RefreeG's share.",
      "The commission is settled inside the creator's payout subaccount at the transaction level. There is no escrow or separate custody: the giver's payment is split so the subaccount receives the creator's 95% share and RefreeG receives the commission together with the platform service fee.",
      "At checkout, the giver's total is the gift plus the 2% platform service fee and the provider's processing fee. Fully funding the ₦10,000 example costs ₦10,000 (the gift) + ₦200 platform service fee + ₦257 Paystack processing fee = ₦10,457. The creator receives ₦9,500.",
      "Items priced while the commission was still added to item prices keep their funding history: gifts already raised keep their original split, fully funded items are unaffected, and the 5% deduction applies only to what is raised from the change onward. The commission is computed from the item price alone, so editing an unfunded item's price recomputes it without compounding. Once an item receives any contribution, its price is locked. The commission rate is controlled server-side; any change is published on this page before it takes effect.",
    ],
  },
  {
    title: "Payouts",
    body: [
      "Campaign donations paid through Paystack are held in the creator's RefreeG Wallet until the creator withdraws them. Other fiat donations are settled through the registered Paystack or Flutterwave sub-account. Eligible crypto donations are converted and auto-settled by Breet to the organizer’s linked bank account. Payouts are in Naira to Nigerian bank accounts, subject to verification and provider requirements. A recorded crypto donation does not necessarily mean bank settlement has completed.",
      "Payouts may be delayed or restricted where verification is incomplete or mismatched, where a fraud report, chargeback or dispute is open, or where the law requires it. Wishlists with unverified owners are capped (see above) rather than blocked.",
    ],
  },
  {
    title: "Failed and reversed payments",
    body: [
      "Failed fiat charges cost nothing: no fee is charged and nothing is recorded against the campaign or wishlist.",
      "If a completed fiat transaction is refunded or charged back, the processing fee is not returned by the provider, so refunds are net of the processing fee. Confirmed fraud is refunded from available funds and the responsible account is suspended.",
    ],
  },
  {
    title: "Receipts and records",
    body: [
      "We email receipts for completed donations when we have the giver’s email address. Wishlist owners receive a payout breakdown — the gift amount, the deducted commission and their 95% share — on contribution and fully funded notifications. Creators can download fiat giving records from their dashboard. For crypto donation or settlement enquiries, contact support@refreeg.com with the transaction reference or blockchain transaction hash.",
    ],
  },
];

export default function FeePolicyPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-ink/60">
        Legal
      </p>
      <h1 className="mt-3 font-fraunces text-4xl font-medium text-ink sm:text-5xl">
        Fee Policy
      </h1>
      <p className="mt-3 text-sm text-ink/60">
        Last updated 26 December 2026 · Eiza Innovations Limited (RC 8032815)
      </p>
      <p className="mt-6 text-base leading-7 text-ink/70">
        Every fee on RefreeG, up front. No hidden charges, no fine print
        surprises. Changes to this page are announced before they take effect.
        See also our{" "}
        <Link
          href="/terms"
          className="font-medium text-blue-accent underline underline-offset-2"
        >
          terms of service
        </Link>{" "}
        and{" "}
        <Link
          href="/privacy"
          className="font-medium text-blue-accent underline underline-offset-2"
        >
          privacy policy
        </Link>
        .
      </p>

      <div className="mt-10 space-y-8">
        {rows.map((row) => (
          <section
            key={row.title}
            className="rounded-xl border border-hairline bg-surface p-6 shadow-subtle sm:p-8"
          >
            <h2 className="text-lg font-semibold text-ink">{row.title}</h2>
            {row.body.map((paragraph) => (
              <p
                key={paragraph.slice(0, 24)}
                className="mt-3 text-sm leading-7 text-ink/70"
              >
                {paragraph}
              </p>
            ))}
          </section>
        ))}

        <section className="rounded-xl border border-hairline bg-surface p-6 shadow-subtle sm:p-8">
          <h2 className="text-lg font-semibold text-ink">
            Provider fee breakdown
          </h2>
          <ul className="mt-3 space-y-3">
            {processingFees.map((fee) => (
              <li key={fee.provider} className="text-sm leading-7 text-ink/70">
                <span className="font-semibold text-ink">{fee.provider}:</span>{" "}
                {fee.detail}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="mt-10 rounded-xl border border-hairline bg-bone p-6">
        <p className="text-sm font-semibold text-ink">Related policies</p>
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <Link
            href="/terms"
            className="text-blue-accent underline underline-offset-2"
          >
            Terms of service
          </Link>
          <Link
            href="/privacy"
            className="text-blue-accent underline underline-offset-2"
          >
            Privacy policy
          </Link>
          <Link
            href="/faq"
            className="text-blue-accent underline underline-offset-2"
          >
            FAQ
          </Link>
        </div>
      </div>
    </main>
  );
}
