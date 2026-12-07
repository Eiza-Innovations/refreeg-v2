import { formatNairaShort } from "@/lib/causes/discover-summary";
import type { RiskFacts, RiskSignal } from "@/types/campaign-analytics-types";

const NEW_ACCOUNT_DAYS = 14;

/** Every check that can raise a campaign's score; `false` means it did not. */
export function riskSignals({
  accountName,
  fullName,
  nameShared,
  isBlocked,
  goal,
  accountAgeDays,
  donorCount,
  topShare,
  creatorTotal,
  firstTwoDays,
  imageTwin,
  storyTwin,
  removals,
  rejectedReceipts,
  hasKyc,
}: RiskFacts) {
  const candidates: (RiskSignal | false)[] = [
    Boolean(imageTwin) && {
      key: "reused_image",
      label: "Image reused",
      weight: 34,
      detail: `Same image as “${imageTwin}”`,
    },
    Boolean(storyTwin) && {
      key: "duplicate_story",
      label: "Duplicate story",
      weight: 26,
      detail: `Story matches “${storyTwin}”`,
    },
    removals > 0 && {
      key: "prior_removal",
      label: "Earlier campaign removed",
      weight: 24,
      detail: `${removals} of this creator's campaigns were taken down`,
    },
    isBlocked && {
      key: "blocked_creator",
      label: "Creator blocked",
      weight: 22,
      detail: "The creator's account is blocked",
    },
    donorCount >= 3 &&
      topShare >= 0.5 && {
        key: "donor_concentration",
        label: "One donor dominates",
        weight: 20,
        detail: `${Math.round(topShare * 100)}% of the money came from one donor`,
      },
    creatorTotal > 0 && {
      key: "self_donation",
      label: "Creator donated",
      weight: 18,
      detail: `${formatNairaShort(creatorTotal)} came from the creator's own account`,
    },
    Boolean(accountName) &&
      !nameShared && {
        key: "bank_name_mismatch",
        label: "Bank name differs",
        weight: 18,
        detail: `Payout account “${accountName}” doesn't match ${fullName}`,
      },
    rejectedReceipts > 0 && {
      key: "rejected_receipt",
      label: "Receipt rejected",
      weight: 16,
      detail: `${rejectedReceipts} receipt(s) rejected in review`,
    },
    !hasKyc && {
      key: "no_kyc",
      label: "No approved ID",
      weight: 14,
      detail: "The creator hasn't passed identity checks",
    },
    goal > 0 &&
      firstTwoDays >= goal * 0.8 && {
        key: "fast_raise",
        label: "Raised very fast",
        weight: 14,
        detail: `${Math.round((firstTwoDays / goal) * 100)}% of the goal in the first 2 days`,
      },
    accountAgeDays < NEW_ACCOUNT_DAYS && {
      key: "new_account",
      label: "New account",
      weight: 12,
      detail: `Account opened ${Math.max(0, accountAgeDays)} day(s) before launch`,
    },
  ];
  return candidates;
}
