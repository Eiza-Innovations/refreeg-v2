import { Prisma } from "@prisma/client";
import type {
  AudienceFilters,
  AudienceSpec,
  AudienceTable,
  EmailAudience,
} from "@/types/email-audience-types";

const { sql } = Prisma;

/** Everything is evaluated against `profiles p`; joins are EXISTS subqueries. */
const exists = (table: AudienceTable, where?: Prisma.Sql) =>
  sql`EXISTS (SELECT 1 FROM ${Prisma.raw(table)} t WHERE t.user_id = p.id${where ? sql` AND ${where}` : Prisma.empty})`;

const KYC_IN_REVIEW = ["pending", "submitted", "resubmitted"];

const kycApproved = exists("kyc_verifications", sql`t.status = 'approved'`);
const kycInReview = exists(
  "kyc_verifications",
  sql`t.status = ANY(${KYC_IN_REVIEW}::text[])`,
);

/** Escapes LIKE wildcards so admins' text is matched literally. */
const likePattern = (text: string) => `%${text.replace(/[\\%_]/g, "\\$&")}%`;

const all = (parts: Prisma.Sql[]) =>
  Prisma.join(
    parts.map((part) => sql`(${part})`),
    " AND ",
  );

/** Has an email, is not blocked, and has not unsubscribed from announcements. */
const reachable = sql`p.email IS NOT NULL AND p.marketing_emails AND p.is_blocked IS NOT TRUE`;

/** Who is in a preset group, ignoring whether they can be emailed. */
function membership(
  audience: EmailAudience,
  { includeEmails }: AudienceSpec,
): Prisma.Sql {
  const campaignOwner = exists("causes", sql`t.status = 'approved'`);
  switch (audience) {
    case "all_users":
      return sql`TRUE`;
    case "campaign_owners":
      return campaignOwner;
    case "campaign_owners_verified":
      return all([campaignOwner, kycApproved]);
    case "donors":
      return exists("donations", sql`t.status = 'completed'`);
    case "verified_users":
      return kycApproved;
    case "organisations":
      return sql`p.account_type = 'organization'`;
    case "specific_people":
      return sql`lower(p.email) = ANY(${includeEmails.map((email) => email.toLowerCase())}::text[])`;
  }
}

/** true keeps people who match, false keeps people who do not. */
const wanted = (value: boolean, condition: Prisma.Sql) =>
  value ? condition : sql`NOT (${condition})`;

function kycCondition(status: NonNullable<AudienceFilters["kyc"]>) {
  switch (status) {
    case "approved":
      return kycApproved;
    case "pending":
      return all([kycInReview, sql`NOT ${kycApproved}`]);
    case "rejected":
      return all([
        exists("kyc_verifications", sql`t.status = 'rejected'`),
        sql`NOT ${kycApproved}`,
        sql`NOT ${kycInReview}`,
      ]);
    case "none":
      return sql`NOT ${exists("kyc_verifications")}`;
  }
}

/** Donation totals need grouping, so they use one bounded subquery. */
function donationTotals({
  minTotalDonated,
  minDonationCount,
}: AudienceFilters) {
  const having: Prisma.Sql[] = [];
  if (minTotalDonated)
    having.push(sql`SUM(d.amount) >= ${minTotalDonated}::numeric`);
  if (minDonationCount) having.push(sql`COUNT(*) >= ${minDonationCount}::int`);
  if (!having.length) return null;
  return sql`p.id IN (
    SELECT d.user_id FROM donations d
    WHERE d.status = 'completed' AND d.user_id IS NOT NULL
    GROUP BY d.user_id
    HAVING ${all(having)}
  )`;
}

/** Joined dates are Lagos calendar days, as a half-open range that can use the index. */
function joinedRange({ joinedFrom, joinedTo }: AudienceFilters) {
  const parts: Prisma.Sql[] = [];
  if (joinedFrom) {
    parts.push(
      sql`p.created_at >= ((${joinedFrom}::date)::timestamp AT TIME ZONE 'Africa/Lagos')`,
    );
  }
  if (joinedTo) {
    parts.push(
      sql`p.created_at < (((${joinedTo}::date + 1))::timestamp AT TIME ZONE 'Africa/Lagos')`,
    );
  }
  return parts;
}

function filterConditions(filters: AudienceFilters) {
  const parts: Prisma.Sql[] = [...joinedRange(filters)];
  if (filters.location) {
    const pattern = likePattern(filters.location);
    parts.push(
      sql`(p.location ILIKE ${pattern} ESCAPE '\\' OR p.interest_location ILIKE ${pattern} ESCAPE '\\')`,
    );
  }
  if (filters.lastDonatedWithinDays) {
    parts.push(
      exists(
        "donations",
        sql`t.status = 'completed' AND t.created_at >= now() - make_interval(days => ${filters.lastDonatedWithinDays}::int)`,
      ),
    );
  }
  const totals = donationTotals(filters);
  if (totals) parts.push(totals);

  const flags: [boolean | undefined, Prisma.Sql][] = [
    [filters.hasActiveCampaign, exists("causes", sql`t.status = 'approved'`)],
    [filters.startedPetition, exists("petitions")],
    [filters.signedPetition, exists("signatures", sql`t.status = 'completed'`)],
    [filters.hasWishlist, exists("wishlists", sql`t.status = 'active'`)],
    [
      filters.gaveToWishlist,
      exists("wishlist_contributions", sql`t.status = 'completed'`),
    ],
  ];
  for (const [value, condition] of flags) {
    if (value !== undefined) parts.push(wanted(value, condition));
  }
  if (filters.kyc) parts.push(kycCondition(filters.kyc));
  return parts;
}

/** The WHERE clause for an audience; use it with `FROM profiles p`. */
export function audienceWhere(
  spec: AudienceSpec,
  channel: "email" | "web" = "email",
) {
  const parts = [
    channel === "email" ? reachable : sql`p.is_blocked IS NOT TRUE`,
    membership(spec.base, spec),
    ...filterConditions(spec.filters),
    ...spec.excludeGroups.map((group) => sql`NOT (${membership(group, spec)})`),
  ];
  if (spec.excludeEmails.length) {
    parts.push(
      sql`lower(p.email) <> ALL(${spec.excludeEmails.map((email) => email.toLowerCase())}::text[])`,
    );
  }
  return all(parts);
}
