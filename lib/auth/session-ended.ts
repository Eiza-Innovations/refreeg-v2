/** Shared by the server, which detects it, and the client, which shows it. */
export const SESSION_ENDED_MESSAGE =
  "Your session is no longer valid. Please sign in again.";

export const SESSION_ENDED_REASON = "session-ended";

export const SESSION_ENDED_SIGNIN_URL = `/auth/signin?redirect=%2Fonboarding&reason=${SESSION_ENDED_REASON}`;
