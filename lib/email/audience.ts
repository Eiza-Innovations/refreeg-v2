import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { audienceWhere } from "@/lib/email/audience-sql";
import { UNMATCHED_SHOWN } from "@/lib/schemas/email-audience.schema";
import type {
  AudienceRecipient,
  AudienceSpec,
} from "@/types/email-audience-types";

export async function countAudience(spec: AudienceSpec) {
  const [row] = await prisma.$queryRaw<{ count: bigint }[]>(
    Prisma.sql`SELECT COUNT(*) AS count FROM profiles p WHERE ${audienceWhere(spec)}`,
  );
  return Number(row.count);
}

/** Next page of recipients after `afterId`, in id order so a run can resume. */
export function getRecipientBatch(
  spec: AudienceSpec,
  afterId: string | null,
  take: number,
) {
  const after = afterId
    ? Prisma.sql`AND p.id > ${afterId}::uuid`
    : Prisma.empty;
  return prisma.$queryRaw<AudienceRecipient[]>(Prisma.sql`
    SELECT p.id, p.email,
           p.first_name AS "firstName", p.last_name AS "lastName",
           p.display_name AS "displayName", p.full_name AS "fullName"
    FROM profiles p
    WHERE ${audienceWhere(spec)} ${after}
    ORDER BY p.id
    LIMIT ${take}::int
  `);
}

/**
 * Addresses in a "specific people" list that will not receive the email:
 * not a RefreeG account, unsubscribed, blocked, or ruled out by a filter.
 * One scan of profiles, whatever the list size.
 */
export async function unmatchedAddresses(spec: AudienceSpec) {
  if (spec.base !== "specific_people" || spec.includeEmails.length === 0) {
    return [];
  }
  const emails = spec.includeEmails.map((email) => email.toLowerCase());
  const rows = await prisma.$queryRaw<{ email: string }[]>(Prisma.sql`
    SELECT e AS email FROM unnest(${emails}::text[]) AS e
    WHERE e NOT IN (SELECT lower(p.email) FROM profiles p WHERE ${audienceWhere(spec)})
    LIMIT ${UNMATCHED_SHOWN}::int
  `);
  return rows.map((row) => row.email);
}
