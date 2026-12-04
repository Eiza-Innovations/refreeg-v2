"use server";

/**
 * Emails the browser may ask for. Each goes only to the signed-in account:
 * no recipient or name is ever accepted from the caller.
 */
import { getCurrentUser } from "@/actions/users/auth-actions";
import * as mail from "@/services/mail";
import type {
  BankAccountEmailInput,
  CauseReviewEmailInput,
  DraftReminderEmailInput,
  PetitionReviewEmailInput,
  UnfinishedDonationEmailInput,
} from "@/types/mail-types";

const NOT_SIGNED_IN = { success: false, error: "User not found" };

export async function sendCauseUnderReviewEmail({
  causeName,
  reviewTimeframe,
  dashboardUrl,
}: CauseReviewEmailInput) {
  if (!(await getCurrentUser())) return NOT_SIGNED_IN;
  return mail.sendCauseUnderReviewEmail({
    causeName,
    reviewTimeframe,
    dashboardUrl,
  });
}

export async function sendCauseEditedEmail({
  causeName,
  reviewTimeframe,
  dashboardUrl,
}: CauseReviewEmailInput) {
  if (!(await getCurrentUser())) return NOT_SIGNED_IN;
  return mail.sendCauseEditedEmail({
    causeName,
    reviewTimeframe,
    dashboardUrl,
  });
}

export async function sendPetitionUnderReviewEmail({
  petitionName,
  reviewTimeframe,
}: PetitionReviewEmailInput) {
  if (!(await getCurrentUser())) return NOT_SIGNED_IN;
  return mail.sendPetitionUnderReviewEmail({ petitionName, reviewTimeframe });
}

export async function sendBankAccountAddedEmail({
  bankName,
  accountNumber,
  accountName,
}: BankAccountEmailInput) {
  if (!(await getCurrentUser())) return NOT_SIGNED_IN;
  return mail.sendBankAccountAddedEmail({
    bankName,
    accountNumber,
    accountName,
  });
}

export async function sendUnfinishedDonationEmail({
  causeName,
  continueUrl,
}: UnfinishedDonationEmailInput) {
  if (!(await getCurrentUser())) return NOT_SIGNED_IN;
  return mail.sendUnfinishedDonationEmail({ causeName, continueUrl });
}

export async function sendIncompleteCauseSetupEmail({
  continueUrl,
}: DraftReminderEmailInput) {
  if (!(await getCurrentUser())) return NOT_SIGNED_IN;
  return mail.sendIncompleteCauseSetupEmail({ continueUrl });
}

export async function sendIncompletePetitionDraftEmail({
  continueUrl,
}: DraftReminderEmailInput) {
  if (!(await getCurrentUser())) return NOT_SIGNED_IN;
  return mail.sendIncompletePetitionDraftEmail({ continueUrl });
}
