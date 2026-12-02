import { Prisma } from "@prisma/client";

const DATABASE_FAILURE = "Could not complete that. Please try again.";

/**
 * The message an action returns for a caught error. Database errors are
 * logged and replaced with a stable message so table and query details never
 * reach the browser; any other Error (a failed auth check, a limit we threw
 * on purpose) keeps its own message.
 */
export function actionErrorMessage(error: unknown) {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError ||
    error instanceof Prisma.PrismaClientUnknownRequestError ||
    error instanceof Prisma.PrismaClientValidationError ||
    error instanceof Prisma.PrismaClientInitializationError
  ) {
    console.error("[action] Database error:", error);
    return DATABASE_FAILURE;
  }
  return error instanceof Error ? error.message : "Something went wrong";
}
