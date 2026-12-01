/**
 * Shared soft-delete helpers (Tickets 13 & 14).
 *
 * Convention across petitions, causes and wishlists: a row is "live" when
 * `deleted_at IS NULL`. Public and owner-facing queries MUST scope to live rows
 * only; analytics and admin-history queries read everything (tombstoned rows
 * included) so historical counts stay stable after a deletion.
 *
 * Importing this single object keeps the filter consistent everywhere instead
 * of each query reinventing `{ deleted_at: null }`.
 */
import type { Prisma } from "@prisma/client";

/**
 * Prisma `where` fragment that excludes soft-deleted rows.
 * Spread it into any public/owner query, e.g.
 *   prisma.petitions.findMany({ where: { ...notDeleted(), status: "approved" } })
 */
export const notDeleted = (): { deleted_at: null } => ({ deleted_at: null });

/**
 * Convenience for analytics/admin queries that intentionally read tombstoned
 * rows too. Returns an empty fragment so callers stay self-documenting:
 *   prisma.petitions.findMany({ where: { ...includeDeleted() } })
 */
export const includeDeleted = (): Record<string, never> => ({});

/** Type helper: a where clause that may carry our soft-delete filter. */
export type SoftDeleteWhere = Prisma.Args<
  typeof import("@/lib/prisma").prisma,
  "petition"
>["findFirst"]["where"];
