export type CauseReviewEmailInput = {
  causeName: string;
  reviewTimeframe?: string;
  dashboardUrl: string;
};

export type PetitionReviewEmailInput = {
  petitionName: string;
  reviewTimeframe?: string;
};

export type BankAccountEmailInput = {
  bankName: string;
  accountNumber: string;
  accountName: string;
};

export type UnfinishedDonationEmailInput = {
  causeName: string;
  continueUrl: string;
};

export type DraftReminderEmailInput = {
  continueUrl: string;
};
