import Link from "next/link";
import {
  AlertCircle,
  Globe,
  ShieldCheck,
  Smartphone,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Eyebrow } from "@/components/ui/eyebrow";
import { DATA_RETENTION_POLICY } from "@/lib/config/retention";

export const metadata = {
  title: "Delete Your Account | RefreeG",
  description:
    "How to close your RefreeG account, request data deletion and understand which records we keep.",
};

export default function DeleteAccountInfoPage() {
  return (
    <div className="min-h-screen bg-cream px-4 py-16 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl space-y-8">
        <Card variant="surface" className="shadow-none">
          <CardContent className="p-8">
            <div className="mb-4 flex items-center gap-3">
              <div className="rounded-xl bg-rust/10 p-3 text-rust">
                <Trash2 className="h-6 w-6" />
              </div>
              <div>
                <Eyebrow className="text-ink/45">Privacy &amp; Data</Eyebrow>
                <h1 className="font-fraunces text-2xl text-ink sm:text-3xl">
                  RefreeG Account &amp; Data Deletion
                </h1>
              </div>
            </div>
            <p className="leading-relaxed text-ink/70">
              Close your account in the RefreeG app or on the website. Pause or
              close any active, unpaused campaign with funds first. You can also
              email support to request deletion of specific data, including
              guest records, without closing an account.
            </p>
          </CardContent>
        </Card>

        <div className="grid gap-6 sm:grid-cols-2">
          <Card variant="surface" className="shadow-none">
            <CardContent className="p-6">
              <div className="mb-3 flex items-center gap-2 font-semibold text-ink">
                <Smartphone className="h-5 w-5 text-blue-accent" />
                <h2>In the RefreeG Mobile App</h2>
              </div>
              <ol className="list-inside list-decimal space-y-2 text-sm text-ink/70">
                <li>Sign in to the RefreeG mobile app.</li>
                <li>
                  Open the <strong>You</strong> tab and tap the{" "}
                  <strong>Settings</strong> gear icon in the top-right.
                </li>
                <li>
                  Tap <strong>Security</strong>, then tap{" "}
                  <strong>Close account</strong>.
                </li>
                <li>
                  Type <strong>CLOSE</strong> and tap{" "}
                  <strong>Close my account</strong> to permanently delete your
                  account.
                </li>
              </ol>
            </CardContent>
          </Card>

          <Card variant="surface" className="shadow-none">
            <CardContent className="p-6">
              <div className="mb-3 flex items-center gap-2 font-semibold text-ink">
                <Globe className="h-5 w-5 text-blue-accent" />
                <h2>On the RefreeG Website</h2>
              </div>
              <ol className="mb-4 list-inside list-decimal space-y-2 text-sm text-ink/70">
                <li>Sign in to your account at refreeg.com.</li>
                <li>
                  Go to{" "}
                  <strong>Dashboard &rarr; Settings &rarr; Security</strong> (or
                  click <strong>Close account</strong> in the Settings menu).
                </li>
                <li>
                  Open the <strong>Delete Account</strong> section and click{" "}
                  <strong>Delete Account</strong>.
                </li>
              </ol>
              <Button asChild variant="rust" size="sm">
                <Link href="/dashboard/settings/account">
                  Go to Account Settings
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>

        <Card variant="surface" className="shadow-none">
          <CardContent className="space-y-6 p-8">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-forest" />
              <div>
                <h2 className="mb-2 font-fraunces text-lg text-ink">
                  What account closure removes
                </h2>
                <ul className="list-inside list-disc space-y-1.5 text-sm text-ink/70">
                  <li>
                    Your profile information (full name, username, email
                    address, phone number, bio, profile photo, and social links)
                  </li>
                  <li>
                    Verification records in RefreeG. We request cleanup of
                    eligible AWS files and Didit sessions after closure.
                  </li>
                  <li>
                    Saved payout bank details, saved payment card tokens, and
                    push notification device tokens
                  </li>
                  <li>
                    Comments, bookmarks and saved searches. We remove or redact
                    petitions and pages without financial history.
                  </li>
                </ul>
              </div>
            </div>

            <div className="flex items-start gap-3 border-t border-hairline pt-4">
              <AlertCircle className="mt-0.5 h-6 w-6 shrink-0 text-gold-foreground" />
              <div>
                <h2 className="mb-2 font-fraunces text-lg text-ink">
                  What we retain
                </h2>
                <p className="mb-2 text-sm leading-relaxed text-ink/70">
                  We keep financial records for audit, tax and fraud prevention.
                  We may also retain evidence for safety, disputes or legal
                  duties.
                </p>
                <ul className="list-inside list-disc space-y-1.5 text-sm text-ink/70">
                  <li>
                    We remove identifying details from historical gifts where
                    possible. We replace names with{" "}
                    <code>
                      {DATA_RETENTION_POLICY.DELETED_ACCOUNT_DISPLAY_NAME}
                    </code>{" "}
                    and emails with placeholders.
                  </li>
                  <li>
                    Financial records are retained for{" "}
                    <strong>
                      {DATA_RETENTION_POLICY.FINANCIAL_RECORDS_RETENTION_YEARS}{" "}
                      years
                    </strong>{" "}
                    after deletion, subject to legal holds.
                  </li>
                  <li>
                    Campaigns with financial history and wishlists with gifts
                    may remain visible. Contact support to request removal of
                    personal details from those pages.
                  </li>
                </ul>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="text-center text-sm text-ink/60">
          Need help or unable to sign in? Email{" "}
          <a
            href={`mailto:${DATA_RETENTION_POLICY.SUPPORT_EMAIL}?subject=Account%20Deletion%20Request`}
            className="font-medium text-blue-accent hover:underline"
          >
            {DATA_RETENTION_POLICY.SUPPORT_EMAIL}
          </a>{" "}
          or review our{" "}
          <Link
            href="/privacy"
            className="font-medium text-blue-accent hover:underline"
          >
            Privacy Policy
          </Link>
          .
        </div>
      </div>
    </div>
  );
}
