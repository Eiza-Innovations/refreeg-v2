# RefreeG creator wallet (on Paystack)

## Goal

Donations to a cause collect in the creator's RefreeG wallet instead of settling to their bank. The creator withdraws when they want. Each withdrawal costs 5%, on top of the existing service fee.

## Money flow

- Donor pays at checkout as today (gift + service fee + processor fee + tip), but with no `subaccount`, so it all lands with RefreeG.
- Creator wallet is credited the gift amount (less wishlist commission, if wishlists are included).
- Withdraw ₦10,000: ₦10,000 leaves the wallet, ₦500 is our fee, ₦9,500 goes to the bank. Paystack's transfer fee comes out of our ₦500.

## Blockers to clear before code

- **Paystack agreement:** the [Merchant Services Agreement](https://paystack.com/terms#merchant-services-agreement) says we must not act as a payment service provider or provide any form of payment aggregation, on pain of termination. Collecting donations and paying creators later may count. Get Paystack's written approval for this exact flow first.
- **Legal:** app terms, privacy, fees and FAQ now describe the wallet and the 5% fee (drafted on this branch, lawyer to review; ship only with the feature).
- **Paystack setup:** enable Transfers; turn off "Confirm transfers before sending" for automated transfers.
- **Treasury (confirmed):** wallet money is not spent as revenue. Still choose manual settlement or a funded transfer balance.

## Confirmed in Paystack docs

- Transfers: create recipient, then `POST /transfer` with our reference (16-50 characters: a-z, 0-9, `_`, `-`). Retry with the same reference.
- Events: `transfer.success`, `transfer.failed`, `transfer.reversed`. Check status with `GET /transfer/verify/{reference}`.
- Transfer fee: ₦10 up to ₦5,000; ₦25 up to ₦50,000; ₦50 above.
- Webhooks retry for 72 hours without a 200. A newer `Paystack-Signature` header exists; we verify the older `x-paystack-signature`, which works while the secret key exists.

## Data model (amounts in integer kobo)

- `money_wallets`: user (unique), available, pending, status; database check that neither is negative.
- `money_wallet_entries`: append-only; signed amount, type (donation, release, withdrawal, fee, reversal, adjustment), unique key, balance after.
- `withdrawals`: amount, fee, net, bank details snapshot, transfer reference (unique), status.
- `UserWallet` holds reward points; leave it alone.

## Phase 1: ledger

- `lib/money-wallet/`: credit, release, debit; each atomic and safe to repeat. Test duplicates and concurrency on local Docker Postgres only.

## Phase 2: collect donations

- Inside the existing transaction in `lib/donations/record-donation.ts`, add the pending credit, so gift and credit succeed or fail together.
- New checkouts carry `metadata.settlement = "wallet"`; only those are credited. Payments already split to a subaccount are never credited. No backfill.
- Cover one-off, recurring and pledge charges, web and mobile.
- Release pending to available after Paystack settles. On a dispute, freeze that amount.

## Phase 3: withdrawals

- Only to the verified payout account on the profile; require KYC and PIN or OTP; hold after an account change.
- Debit first, then transfer. Handle `transfer.success`, `transfer.failed`, `transfer.reversed`.
- Failed or reversed: return the full amount including the 5%. Verify before any retry, same reference.

## Phase 4: UI, API, admin

- Replace the coming-soon `app/wallet/page.tsx`: balances, withdraw with fee preview, history. Restore nav link; mobile routes under `app/api/mobile/money-wallet/`.
- Admin: stuck withdrawals, freeze, ledger total compared with money at Paystack.
- Follow code standards and design guide.

## Rollout

- Feature flag: staff causes first, then new causes, then everyone, with notice to creators.
- Account deletion refused while balance is above zero.

## Not in v1

- Foreign (Flutterwave) payouts, crypto and partner API donations: unchanged.
- Donor top-up wallet with a dedicated account number (the Chowdeck part): later phase on the same ledger.

## Decide

- Do you still want donor top-up in v1?
- Any minimum withdrawal or cap on the 5%? On ₦1,000,000 it is ₦50,000.
- Does every existing cause move to the wallet, or only new ones?

## Sources

- [Single transfers](https://paystack.com/docs/transfers/single-transfers/), [webhooks](https://paystack.com/docs/payments/webhooks/), [pricing](https://paystack.com/pricing), [terms](https://paystack.com/terms#merchant-services-agreement).
- Not checked: settlement-to-balance setup and dispute events. Later top-up phase: [DVA article](https://support.paystack.com/en/articles/2124866).
