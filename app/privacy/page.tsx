import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal/legal-page";
import { DATA_RETENTION_POLICY } from "@/lib/config/retention";
import { businessAddress } from "@/lib/links";
import type { LegalPageProps } from "@/types/legal-types";

export const metadata: Metadata = {
  title: "Privacy Policy - RefreeG",
  description:
    "How RefreeG processes personal data under the Nigerian NDPA and, where applicable, the GDPR.",
};

const sections: LegalPageProps["sections"] = [
  {
    id: "controller",
    title: "Who controls your data",
    body: [
      "Eiza Innovations Limited (RC 8032815) operates RefreeG and controls personal data used for our website, mobile app and related services.",
      `Our business address is ${businessAddress}.`,
      "This notice covers registered users, guests, beneficiaries, signatories and people mentioned in content. It applies under the Nigeria Data Protection Act 2023 (NDPA) and, where applicable, the EU General Data Protection Regulation (GDPR).",
      "Email support for privacy questions, requests, or contact with our data protection officer or applicable representative. You can contact us even if you have no account.",
    ],
  },
  {
    id: "collection",
    title: "What we collect and why",
    body: [
      "We collect information from you, your device, other users, organisations, payment and verification providers, and public transaction records. We receive reports and supporting evidence from users and generate activity, security and verification records as you use RefreeG.",
      "For accounts and organisations, we use names, contact details, usernames, hashed passwords, login records, profile photos, biographies, social links, roles and organisation documents to identify users, authenticate access and administer services. Optional interests, gender and location help personalise your experience.",
      "For fundraising, giving and advocacy, we process campaigns, proof updates, receipts, wishlists, item prices, petition signatures, messages, comments, images, videos and beneficiary details. We record donation amounts, referrals, rewards, payment references, pledges, recurring gifts, settlement status, refunds and disputes. Guest checkout uses your email for receipts and eligible gift claims.",
      "For payouts, we process bank details, account holder names, provider subaccount identifiers and verification results. For saved payments we use provider tokens and card details such as the last four digits. Crypto payments may involve wallet addresses, network details, amounts and transaction hashes.",
      "For security, support and moderation we process IP addresses, device and browser details, login attempts, diagnostics, activity logs, support correspondence, reports, blocks, evidence and decisions. For notifications we use contact details, preferences and device or browser push tokens.",
    ],
  },
  {
    id: "purposes",
    title: "Legal grounds and choices",
    body: [
      "We rely on contract performance or steps you request before a contract to provide accounts, publish requested content, process gifts, administer pledges and rewards, deliver receipts and settle payments. Without required account, payment or verification information we may be unable to provide the relevant feature.",
      "We rely on legal obligations for applicable tax, accounting, anti-money laundering, reporting and safeguarding duties. We use legitimate interests for security, fraud prevention, dispute resolution, moderation, service reliability and proportionate usage analysis after weighing the impact on your rights. Where necessary and lawful we act to protect life or prevent serious harm.",
      "We rely on consent for optional marketing and other uses requiring permission. You may decline or withdraw consent without affecting earlier lawful processing. Use the unsubscribe link, change your preferences or email support. Essential service and security notices may still reach you.",
    ],
  },
  {
    id: "verification",
    title: "Identity checks and sensitive information",
    body: [
      "Didit may collect government ID details and images, selfies and liveness recordings. It can compare facial features with ID photos, check document authenticity and conduct applicable screening. We receive session identifiers, verification results, scores, decision notes and supporting records. These checks help prevent impersonation and determine payout eligibility. Failed or incomplete checks can delay or prevent payouts.",
      "Health stories, petition activity and identity checks may reveal sensitive information, including health, political beliefs or biometric data used to identify you. We require a lawful basis and a permitted condition for sensitive processing, such as explicit consent or a specific legal authorisation. Public posting is optional. Avoid sensitive details unless necessary and authorised.",
      "Automated checks can flag discrepancies or affect verification status. You can ask for an explanation, correct information, contest a decision and request human review by emailing support. Where required, we apply safeguards against solely automated decisions with legal or similarly significant effects.",
    ],
  },
  {
    id: "recipients",
    title: "Providers and other recipients",
    body: [
      "Paystack and Flutterwave receive relevant contact, transaction, bank, payout and verification details to process payments, save payment methods, settle funds and handle reversals. Breet receives relevant crypto transaction and settlement details to convert eligible USDT gifts and pay organisers. Didit processes identity and verification information for the checks described above.",
      "Amazon Web Services (AWS) provides hosting and storage, including S3 storage for uploaded media and documents. Sentry receives diagnostic and error reports. Database, email and notification providers process the records, addresses, message content and tokens needed to deliver their services.",
      "Processors act on our instructions under contractual safeguards. Providers may also act as independent controllers for their own legal, security or financial duties. Their own notices govern those uses. We may disclose necessary information to banks, advisers, regulators, courts, law enforcement and child safety authorities where lawful and necessary.",
      "Creators and authorised organisation members may see relevant giving records and messages. Public profiles, campaigns, wishlists, petitions and comments can be viewed, copied or shared by others. Check visibility before posting. An anonymous display name hides your public identity for that gift while we and payment providers may still identify you. Public blockchain records may remain accessible indefinitely.",
    ],
  },
  {
    id: "devices",
    title: "Cookies and device permissions",
    body: [
      "We use cookies and local storage for sign-in, onboarding, guest checkout and referrals. The ref_v1 referral cookie lasts 30 minutes. You can clear browser storage or disable cookies, which may interrupt these features. We use campaign activity, share and funnel events to measure usage and improve the service.",
      "Where you enable them, device permissions support notifications, taking photos or choosing files for uploads and verification. You can revoke permissions in device settings. Revoking a permission does not erase earlier submissions.",
    ],
  },
  {
    id: "retention",
    title: "How long we keep information",
    body: [
      "We retain account and verification data while needed to operate your account, verify eligibility and meet legal duties. We keep support, moderation and safety records for as long as needed to resolve the matter, prevent repeat abuse, protect people and meet applicable legal requirements. We limit access to retained records.",
      `We retain financial and audit records for ${DATA_RETENTION_POLICY.FINANCIAL_RECORDS_RETENTION_YEARS} years after account or record deletion for accounting, tax, fraud prevention and regulatory purposes. We retain records of removed campaigns, petitions and wishlists and related activity for ${DATA_RETENTION_POLICY.SOFT_DELETED_RECORD_RETENTION_YEARS} years after removal to preserve historical totals.`,
      `We keep identifying links in campaign funnel and sharing events for up to ${DATA_RETENTION_POLICY.ANALYTICS_EVENT_RETENTION_MONTHS} months from the event. We then remove session, user and reference links. Server and security logs rotate after ${DATA_RETENTION_POLICY.SECURITY_LOGS_RETENTION_DAYS} days. We may keep aggregate statistics that contain no personal data indefinitely.`,
      "We may retain necessary records longer for a legal hold, investigation, outstanding payment or claim. When the reason ends we delete or anonymise the data unless another lawful purpose applies. Providers may retain their own records under separate obligations.",
    ],
  },
  {
    id: "deletion",
    title: "Account and data deletion",
    body: [
      "In the app, open You → Settings → Security → Close account. On the website, open Dashboard → Settings → Security → Delete Account. Pause or close any active, unpaused campaign with funds first. For help, loss of access, guest data or specific deletion requests, email support. We may verify your identity before acting.",
      "Closure ends account access and removes profile details, saved credentials, verification records and personal settings. We remove or redact unfunded pages and replace identifying details on historical giving records where possible. Campaigns with financial history and wishlists with gifts may remain, including previously published content. Contact us to request removal of personal details from those pages.",
      "After closure we request cleanup of eligible AWS files and Didit sessions. Provider cleanup may take longer than account closure. We cannot erase public blockchain entries or copies held by others. We restrict retained data to the purposes described above and explain any applicable limits on your request.",
    ],
  },
  {
    id: "rights",
    title: "Your rights and complaints",
    body: [
      "You can ask whether we process your data, learn its sources, purposes, recipients and retention periods, obtain a copy, correct errors, request erasure or restrict processing. Where applicable you can receive a portable, machine-readable copy and request transfer to another controller. You can object to processing based on legitimate interests and object to direct marketing at any time.",
      "Email support with your request and enough detail to locate the records. We may verify your identity or a representative’s authority. We respond without undue delay within applicable deadlines. Under the GDPR we respond within one month of receipt. For complex or numerous requests we may extend by up to two further months and explain why within the first month. We explain any refusal and available remedies.",
      "You can complain directly to the Nigeria Data Protection Commission (NDPC) or, where the GDPR applies, the supervisory authority where you live, work or believe a violation occurred. You may also seek judicial relief.",
    ],
  },
  {
    id: "transfers",
    title: "International transfers",
    body: [
      "Our providers may store or access data outside Nigeria, including in countries with different privacy laws. We require an applicable transfer mechanism, such as an adequacy decision or recognised contractual safeguards. For transfers subject to the GDPR, these may include European Commission standard contractual clauses. We use a statutory exception only where its conditions apply. Email support for the relevant destinations, transfer basis and a copy of applicable safeguards.",
    ],
  },
  {
    id: "security",
    title: "Security and breaches",
    body: [
      "We use encryption in transit, password hashing, access controls and administrative audit logs. We investigate incidents and notify the NDPC, other competent authorities and affected individuals when required, within applicable deadlines. Report suspected compromise to support promptly.",
    ],
  },
  {
    id: "children",
    title: "Children and safeguarding",
    body: [
      "Accounts are for adults aged 18 or older. Adults may raise funds for children with appropriate authority and any required parent or guardian consent. Share only necessary details and protect the child’s privacy. If we discover an underage account, we restrict access and remove personal data unless retention is necessary for safety, legal or financial reasons.",
      "Report concerns through the app or email our child safety contact. We may preserve evidence securely and disclose it to competent authorities as described in our Child Safety Standards.",
    ],
  },
  {
    id: "changes",
    title: "Changes to this notice",
    body: [
      "We publish the date of each update and announce material changes on RefreeG or by email. We give notice before using personal data for a new purpose and obtain fresh consent where required.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      updated="28 December 2026"
      sections={sections}
    >
      This notice explains how RefreeG handles your data. See the{" "}
      <Link className="text-blue-accent underline" href="/terms">
        Terms of Service
      </Link>
      ,{" "}
      <Link className="text-blue-accent underline" href="/terms#child-safety">
        Child Safety Standards
      </Link>{" "}
      and{" "}
      <Link className="text-blue-accent underline" href="/delete-account">
        account deletion instructions
      </Link>
      .
    </LegalPage>
  );
}
