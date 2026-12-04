import type { prisma } from "@/lib/prisma";

/** Transaction handle of the shared client, which omits private columns. */
export type CauseEditTransaction = Omit<
  typeof prisma,
  "$connect" | "$disconnect" | "$on" | "$transaction" | "$extends" | "$use"
>;
