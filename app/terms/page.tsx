import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal/legal-page";
import { DATA_RETENTION_POLICY } from "@/lib/config/retention";
import type { LegalPageProps } from "@/types/legal-types";

export const metadata: Metadata = {
  title: "Terms of Service - RefreeG",
  description:
    "RefreeG rules for fundraising, payouts, refunds, privacy, moderation, appeals and child safety.",
};

const sections: LegalPageProps["sections"] = [
  {
    id: "agreement",
    title: "About these terms",
    body: [
      'RefreeG is a crowdfunding platform operated by Eiza Innovations Limited (RC 8032815), Nigeria ("RefreeG", "we", "us"). These Terms of Service form an agreement between you and Eiza Innovations Limited and govern your use of refreeg.com, the RefreeG mobile app and related services: fundraising campaigns, petitions, wishlists, referral rewards and the tools around them.',
      "By creating an account, giving to a campaign or wishlist, signing a petition or otherwise using the platform, you accept these terms. You must accept these terms before creating or uploading content. If you do not accept them, do not use RefreeG.",
    ],
  },
  {
    id: "eligibility",
    title: "Who can use RefreeG",
    body: [
      "You must be at least 18 years old and legally able to enter contracts. Accounts are personal until you register an organisation, and you are responsible for authorised activity on your account. Keep your credentials safe and tell us immediately if you suspect unauthorised access.",
      "Giving from outside Nigeria is supported through our payment providers, but payouts are made to Nigerian bank accounts in Naira.",
    ],
  },
  {
    id: "verification",
    title: "Accounts, verification and KYC",
    body: [
      "Some actions require identity verification. We verify identity documents through Didit, and payout eligibility depends on it: campaign and wishlist owners need approved identity verification and matching payout details before funds move.",
      "You agree to provide accurate, current information during onboarding, KYC and payout setup. Providing false information, or using another person's identity or documents, is grounds for immediate suspension and a hold on affected payouts while we investigate.",
    ],
  },
  {
    id: "creators",
    title: "Raising money on RefreeG",
    body: [
      "Campaigns, wishlists and petitions are created by users. As a creator you make these commitments.",
    ],
    points: [
      "the story, goal amount, photos and supporting documents you publish are truthful and accurate.",
      "funds raised are used for the stated purpose, and you can account for how they were used.",
      "you will avoid fundraising for anything illegal, fraudulent, hateful, sexual, dangerous or in breach of these terms.",
      "you will obtain approval before relaunching a campaign that was previously taken down or refunded.",
      "you keep proof-of-impact updates on your campaign accurate and current.",
    ],
  },
  {
    id: "giving",
    title: "Giving on RefreeG",
    body: [
      "When you give in Naira to a campaign or a wishlist item, you authorise our payment providers (Paystack, Flutterwave and any provider we later add) to charge the amount you confirmed, in Naira. A gift supports the stated purpose and gives you no ownership, investment return or right to receive goods or services.",
      "Guests can give without an account. We use your email for receipts. You can add an eligible gift to your giving history after verifying ownership.",
      "RefreeG does not guarantee that a campaign reaches its goal, that a creator completes their project, or that a wishlist item is bought. We screen campaigns before they go live and act on reports, but the decision to give is yours. Read the campaign or wishlist, use the verified markers and proof updates, and give accordingly.",
    ],
  },
  {
    id: "fees",
    title: "Fees",
    body: [
      "RefreeG charges givers of Naira donations a platform service fee of 2% of the donation, capped at ₦10,000, on top of the amount they choose to give. Payment processing fees charged by Paystack or Flutterwave also apply. Where offered, an optional platform tip goes to RefreeG. Check the charges and total before confirming payment.",
      "For Naira campaign and petition gifts, the creator’s share is the selected amount before any reversal. Wishlist gifts additionally carry a 5% commission, deducted from the amount the creator raises: givers give toward the item price, the wishlist owner receives 95% of new contributions under this fee model, and the 5% commission is RefreeG's share. For example, a fully funded ₦10,000 item raises ₦10,000 and the owner receives ₦9,500. The commission is disclosed to the creator when an item is created or edited, applies to wishlists only, and is settled inside the creator's payout subaccount at the transaction level. Gifts raised before a commission change keep their original split, and completed or fully funded items are unaffected.",
      <>
        Our{" "}
        <Link className="text-blue-accent underline" href="/crowdfund/fees">
          Fee Policy
        </Link>{" "}
        forms part of these terms and sets out the current charges.
      </>,
    ],
  },
  {
    id: "payouts",
    title: "Payouts, holds and settlement",
    body: [
      "Paystack and Flutterwave settle Naira gifts through registered subaccounts. Breet converts eligible USDT donations on Solana and settles in Naira. A receipt confirms the recorded gift. Bank settlement depends on verification, provider checks and successful transfer. Unverified wishlist owners can collect up to ₦500,000 in total before completing payout verification.",
      "Creators must provide accurate bank details, check settlements and promptly report errors. We may restrict affected funds or ask a provider to delay settlement for mismatched details, suspected misuse, a dispute, legal orders or required checks. We review restrictions as evidence arrives and release eligible funds when the reason ends. We explain the reason and next steps where legally permitted.",
      "For USDT, check the address, network, asset and total before sending. The minimum is 15 USDT. Separate estimated charges apply and the Naira fee cap does not apply. Exchange rates, network costs and provider charges can change the final settlement. A wrong address, network or asset may cause permanent loss. Blockchain transfers are generally irreversible.",
    ],
  },
  {
    id: "refunds",
    title: "Refunds and chargebacks",
    body: [
      "Completed gifts are generally final. A change of mind, missed goal or removed campaign alone does not trigger an automatic refund. We investigate duplicate, unauthorised, fraudulent and misdirected payments. We refund confirmed duplicates and fraudulent gifts from available funds and provide any remedy required by law, including where funds have already been paid out.",
      "Email support with the reference or transaction hash, amount, date and reason. Tell us about any open bank dispute. Never send a PIN, password, security code or full card number. We check the records and explain the outcome. Voluntary Naira refunds exclude unrecovered processing fees. Mandatory refund rights take priority.",
      "A chargeback is a dispute through your bank or card issuer. Contact your issuer promptly for unauthorised charges and observe its deadlines. You may use that process independently of our review. We may share relevant evidence with the issuer and provider. Both parties must cooperate and avoid duplicate recovery.",
    ],
  },
  {
    id: "reversals",
    title: "Responsibility for reversed payments",
    body: [
      "If a gift is reversed, the creator must return the portion already paid to them for that gift. We may deduct that amount from future payouts where lawful. We provide a breakdown and a way to dispute errors. We account for amounts already recovered and reverse our own share as required. A creator is responsible for documented additional costs caused by their fraud, misuse of funds or breach, to the extent permitted by law.",
      "We remain responsible for our own errors and legal duties. A provider’s decision does not remove your right to seek a legal remedy. Closing an account does not cancel an outstanding refund, repayment or dispute.",
    ],
  },
  {
    id: "petitions",
    title: "Petitions",
    body: [
      "Petitions on RefreeG are advocacy tools: signatures and messages are collected and shown to decision-makers as public pressure, not payments. You may not offer or imply payment for signatures, sign with fabricated identities, or use a petition to harass a named individual. We may remove petitions that break these rules or the law.",
    ],
  },
  {
    id: "referrals",
    title: "Referral and EIZA rewards",
    body: [
      "RefreeG may reward users who bring new givers to the platform. Rewards are credited under the rules shown on the referrals page and require, at minimum, that the referred gift is genuine and completed. Self-referrals, fake accounts and collusive gifting void rewards, and we may claw back rewards credited in error.",
      "Refunds and chargebacks cancel EIZA rewards earned on the reversed gift.",
    ],
  },
  {
    id: "conduct",
    title: "Content and conduct",
    body: [
      "You own your content. You give us a non-exclusive, royalty-free licence to store, reproduce, display and share it worldwide as needed to operate RefreeG, including public listings, receipts and sharing tools. The licence ends when the content is removed, except for existing records and copies needed for legal, safety or dispute purposes.",
      "Secure permission before posting someone else’s story, image or personal information. Keep identity documents, private addresses, bank details and medical records out of public posts. You must have a lawful basis and any required explicit consent before sharing sensitive information.",
      "We prohibit harassment, bullying, threats, hate speech, discrimination, sexual content, graphic violence, self-harm promotion, impersonation, scams, spam, malicious links, privacy violations and infringement of intellectual property. Do not scrape private data, bypass security, evade restrictions or use rewards to encourage abuse.",
    ],
  },
  {
    id: "moderation",
    title: "Reports, blocking and enforcement",
    body: [
      "Use Report in the app on a campaign, wishlist, petition, comment or profile, or email support with the link or identifier and a description. You can block a user through the app. Blocking also sends a report for review. Report in good faith and do not retaliate against reporters.",
      `Our moderators review reports against these terms and the available evidence. We aim to review reports within ${DATA_RETENTION_POLICY.MODERATION_SLA_HOURS} hours and prioritise urgent safety risks. We may restrict visibility, remove content, pause fundraising, hold affected payments or suspend or terminate accounts. We may act before review to protect users. We consider severity, risk and repeated violations and can dismiss unsupported reports.`,
      "Where safe and lawful, we explain the decision and the relevant rule to the affected user. We may limit details to protect reporters, children, investigations or confidential information.",
    ],
  },
  {
    id: "appeals",
    title: "Appeals and human review",
    body: [
      "To challenge a moderation, verification, payout or account decision, email support with the subject “Appeal”, the affected account or content link, decision date and why you think it was wrong. Provide relevant evidence through a secure channel if requested. You can appeal without signing in.",
      "A human reviewer will reconsider the decision and explain the result where lawful. We can uphold, change or reverse the action and restore access or content where safe and possible. Restrictions may continue during review. Appeals do not suspend bank deadlines or prevent complaints to authorities.",
    ],
  },
  {
    id: "child-safety",
    title: "Child Safety Standards (CSAE and CSAM)",
    body: [
      "RefreeG, operated by Eiza Innovations Limited and published on Google Play by Gbiyede Tega, prohibits all Child Sexual Abuse and Exploitation (CSAE) and Child Sexual Abuse Material (CSAM) across the app, website and every user interaction. A child is anyone under 18.",
      "Never create, request, possess, upload, share, link to, fund, promote or facilitate CSAM or child exploitation. This includes real, altered and AI-generated material, sexualised depictions of children, grooming, sexual solicitation, sextortion, trafficking and arrangements to abuse a child. No fundraising purpose or claimed consent excuses these acts.",
      "Adults fundraising for children must have appropriate authority and any required parent or guardian permission. Protect the child’s identity, location and health information. Never use a child’s image or story to exploit, humiliate or endanger them.",
      `Use Report in the app or email our designated child safety contact at ${DATA_RETENTION_POLICY.SUPPORT_EMAIL} with the account or link and a short description. Do not download, copy, forward or attach suspected material. If a child is in immediate danger, contact local emergency services or police immediately.`,
      "We urgently restrict access to suspected material, suspend implicated accounts as needed, preserve evidence securely and escalate to the appropriate authorities. We remove confirmed material, permanently ban responsible users and report confirmed CSAM to the National Center for Missing & Exploited Children (NCMEC) or the appropriate regional authority. We report suspected abuse as required by law and cooperate with lawful investigations.",
    ],
  },
  {
    id: "privacy",
    title: "Personal data and your rights",
    body: [
      "Our Privacy Policy explains what we collect, why, the legal grounds, recipients, international transfers and retention periods under Nigeria’s Data Protection Act 2023 and, where applicable, the GDPR. We use Paystack and Flutterwave for payments, Didit for identity checks and Amazon Web Services (AWS) for hosting and storage.",
      "You can ask for access, correction, a portable copy, erasure, restriction or human review, object to processing, withdraw consent or complain to a regulator. Email support to exercise your rights. Accepting these terms does not give consent for optional processing.",
    ],
  },
  {
    id: "closure",
    title: "Account closure and suspension",
    body: [
      "Use Settings → Security → Close account in the app or follow the account deletion instructions on the website. Pause or close any active, unpaused campaign with funds first. If you cannot sign in or need help, email support. You can request deletion of specific data without closing your account.",
      "We revoke access and remove account data as described in the Privacy Policy. We retain necessary financial, safety and dispute records. Fundraising pages with financial history may remain. We may suspend or terminate access for breaches, failed verification, security risks or legal requirements. We resolve outstanding eligible payouts subject to the checks and reversals above.",
    ],
  },
  {
    id: "liability",
    title: "Liability and legal rights",
    body: [
      "Creators are responsible for their statements, permissions, use of funds and obligations to beneficiaries. We cannot guarantee a project’s outcome, uninterrupted access or a particular settlement date. To the extent permitted by law, we exclude liability for indirect or consequential loss and events outside our reasonable control.",
      "Where lawful, our total liability for claims arising from your use of RefreeG is limited to the amount you gave or raised through RefreeG in the six months before the claim. This cap does not apply to amounts owed to you, mandatory refunds, fraud, wilful misconduct, gross negligence, death or personal injury, statutory data protection remedies or any liability the law protects from limitation. Your mandatory consumer rights remain intact.",
    ],
  },
  {
    id: "law",
    title: "Governing law and changes",
    body: [
      "Nigerian law governs these terms and Nigerian courts have jurisdiction, subject to mandatory protections and your right to bring a claim in another competent forum. You may contact a regulator or seek legal relief without first using our internal process.",
      "We announce material changes on RefreeG or by email before they take effect. Changes apply prospectively. We seek fresh acceptance where required. Send questions, reports, appeals and legal notices to support@refreeg.com.",
    ],
  },
];

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      updated="28 December 2026"
      sections={sections}
    >
      These terms apply to RefreeG on the web and in the mobile app. Read our{" "}
      <Link className="text-blue-accent underline" href="/privacy">
        Privacy Policy
      </Link>{" "}
      and{" "}
      <Link className="text-blue-accent underline" href="/delete-account">
        account deletion instructions
      </Link>
      .
    </LegalPage>
  );
}
