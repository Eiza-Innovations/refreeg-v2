# Organisation verification (company KYB)

Organisation accounts are verified by an admin reviewing company documents. Individual (Didit) KYC does not apply to them.

## Flow

1. Owner or admin uploads documents at `/dashboard/settings/kyc` (or `/organization/verification`). CAC certificate, CAC status report and 1 to 5 director IDs are required.
2. Admins are emailed and review at `/dashboard/admin/organizations/verifications`. Rejection needs a note.
3. The organisation is emailed and sees an in-app notification.

## What approval unlocks

| Action                                 | Rule                                  |
| -------------------------------------- | ------------------------------------- |
| Create campaign, petition, wishlist    | Organisation approved; viewers cannot |
| Add or change payout account           | Organisation approved                 |
| Existing campaigns and payout accounts | Unchanged                             |

Owners and admins are emailed when a teammate creates a campaign or petition. Renaming the organisation or changing its registration number after approval restarts verification.

The rules live in `lib/organizations/verification-gate.ts`.
