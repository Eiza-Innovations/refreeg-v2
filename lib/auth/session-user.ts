import { cache } from "react";
import { auth } from "@/lib/auth/auth";

export interface SessionUser {
  id: string;
  email: string | null;
  name: string | null;
}

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const session = await auth();
  const user = session?.user;

  if (!user?.id) return null;

  return {
    id: user.id,
    email: user.email ?? null,
    name: user.name ?? null,
  };
});
