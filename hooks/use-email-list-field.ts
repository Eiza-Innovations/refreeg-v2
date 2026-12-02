"use client";

import { useEffect, useState } from "react";
import { parseEmails } from "@/lib/email/parse-emails";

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
