import "server-only";
import { auth } from "@/lib/auth/auth";
import { getUserRole } from "@/lib/auth/admin-auth";

export async function getAuthenticatedUser(): Promise<
  | { ok: true; userId: string; email?: string | null }
  | { ok: false; error: string }
> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return { ok: false, error: "Sign in to continue." };
  }
  return { ok: true, userId, email: session.user.email };
}

export async function getAdminActor(): Promise<
  { ok: true; userId: string } | { ok: false; error: string }
> {
  const actor = await getAuthenticatedUser();
  if (!actor.ok) return actor;
  const role = await getUserRole(actor.userId);
  if (role !== "admin" && role !== "manager") {
    return { ok: false, error: "Admin access is required." };
  }
  return { ok: true, userId: actor.userId };
}
