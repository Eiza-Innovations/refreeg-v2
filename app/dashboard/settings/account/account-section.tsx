import { DeleteAccountCard } from "../delete-account-card";
import { PasswordForm } from "../password-form";
import { EmailCard } from "./email-card";
import type { AccountEmailProps } from "@/types/settings-types";

/** Email, password and account closure: the Security section's content. */
export function AccountSection({ email }: AccountEmailProps) {
  return (
    <div className="space-y-6">
      {email ? <EmailCard email={email} /> : null}
      <PasswordForm />
      <DeleteAccountCard email={email} />
    </div>
  );
}
