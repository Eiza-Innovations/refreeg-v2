/** The three-way select value for a yes/no filter: yes, no, or any (unset). */
export const yesNoValue = (value: boolean | undefined) =>
  value === undefined ? "any" : value ? "yes" : "no";

/** The filter value for a three-way select choice; "any" clears it. */
export const fromYesNoValue = (choice: string) =>
  choice === "any" ? undefined : choice === "yes";

/** A number from a text box, or nothing when it is empty or not a number. */
export const numberOrUndefined = (text: string) =>
  text === "" || Number.isNaN(Number(text)) ? undefined : Number(text);
