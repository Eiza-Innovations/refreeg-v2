"use client";

import { useEffect, useState } from "react";

/** Addresses may be separated by spaces, commas, semicolons or new lines. */
const parseEmails = (text: string) =>
  text
    .split(/[\s,;]+/)
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);

/**
 * A textarea backed by a list of addresses. Typing needs the raw text (a
 * trailing comma must survive), so it is kept locally and re-synced only when
 * the list changes from outside, such as when a saved audience is loaded.
 */
export function useEmailListField(
  emails: string[],
  onChange: (emails: string[]) => void,
) {
  const [text, setText] = useState(emails.join("\n"));

  useEffect(() => {
    setText((current) =>
      parseEmails(current).join() === emails.join()
        ? current
        : emails.join("\n"),
    );
  }, [emails]);

  return {
    text,
    onTextChange: (next: string) => {
      setText(next);
      onChange(parseEmails(next));
    },
  };
}
