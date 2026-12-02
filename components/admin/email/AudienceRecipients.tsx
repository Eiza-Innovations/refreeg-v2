"use client";

import { CalloutBanner } from "@/components/ui/callout-banner";
import { AudienceEmailList } from "@/components/admin/email/AudienceEmailList";
import { errorUnder } from "@/lib/email/form-errors";
import {
  MAX_INCLUDED_EMAILS,
  UNMATCHED_SHOWN,
} from "@/lib/schemas/email-audience.schema";
import type { AudienceRecipientsProps } from "@/types/email-audience-types";

/** The addresses an announcement goes to when the audience is "Specific people". */
export function AudienceRecipients({
  spec,
  unmatched,
  errors,
  onChange,
}: AudienceRecipientsProps) {
  return (
    <div className="space-y-3">
      <AudienceEmailList
        id="audience-include-emails"
        label="Email addresses"
        emails={spec.includeEmails}
        rows={4}
        hint={`Paste up to ${MAX_INCLUDED_EMAILS} addresses, separated by commas, spaces or new lines. Only RefreeG accounts that have not unsubscribed can receive it.`}
        error={errorUnder(errors, "audience.includeEmails")}
        onChange={(includeEmails) => onChange({ ...spec, includeEmails })}
      />
      {unmatched.length > 0 && (
        <CalloutBanner
          variant="neutral"
          title={`${unmatched.length}${unmatched.length >= UNMATCHED_SHOWN ? "+" : ""} of these won't receive it`}
          description={`${unmatched.join(", ")}. They are not a RefreeG account, have unsubscribed, are blocked, or are ruled out by a filter.`}
        />
      )}
    </div>
  );
}
