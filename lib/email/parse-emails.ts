/** Addresses may be separated by spaces, commas, semicolons or new lines. */
export const parseEmails = (text: string) =>
  text
    .split(/[\s,;]+/)
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
