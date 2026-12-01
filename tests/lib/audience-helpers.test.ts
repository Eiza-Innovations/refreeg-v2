/**
 * @jest-environment node
 */
import {
  fromYesNoValue,
  numberOrUndefined,
  yesNoValue,
} from "@/lib/email/audience-filter-input";
import { mismatchedTags } from "@/lib/email/merge-tag-warnings";
import { blockLabel, newBlock } from "@/lib/email/block-field";
import { errorUnder } from "@/lib/email/form-errors";
import { toDateTimeLocalValue } from "@/lib/format-date";
import { audienceLabel } from "@/lib/email/audience-spec";

describe("yes/no filter choices", () => {
  it("round-trips yes, no and any", () => {
    for (const value of [true, false, undefined]) {
      expect(fromYesNoValue(yesNoValue(value))).toBe(value);
    }
    expect(yesNoValue(undefined)).toBe("any");
  });
});

describe("numberOrUndefined", () => {
  it("reads numbers and treats empty or junk as unset", () => {
    expect(numberOrUndefined("50000")).toBe(50000);
    expect(numberOrUndefined("0")).toBe(0);
    expect(numberOrUndefined("")).toBeUndefined();
    expect(numberOrUndefined("abc")).toBeUndefined();
  });
});

describe("mismatchedTags", () => {
  it("lists donation tags used outside the donors audience", () => {
    expect(
      mismatchedTags(new Set(["total_donated", "first_name"]), "all_users"),
    ).toEqual(["Total donated"]);
    expect(mismatchedTags(new Set(["total_donated"]), "donors")).toEqual([]);
  });

  it("warns about campaign_raised unless the audience is campaign owners", () => {
    expect(mismatchedTags(new Set(["campaign_raised"]), "donors")).toEqual([
      "Campaign raised",
    ]);
    expect(
      mismatchedTags(new Set(["campaign_raised"]), "campaign_owners_verified"),
    ).toEqual([]);
  });
});

describe("blocks", () => {
  it("makes an empty block of each type, with a given or random id", () => {
    expect(newBlock("heading", "h1")).toEqual({
      id: "h1",
      type: "heading",
      text: "",
    });
    expect(newBlock("image", "i1")).toEqual({
      id: "i1",
      type: "image",
      key: "",
      alt: "",
      href: "",
    });
    expect(newBlock("button", "b1")).toEqual({
      id: "b1",
      type: "button",
      label: "",
      url: "",
    });
    expect(newBlock("paragraph").id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("names block types for admins", () => {
    expect(blockLabel("paragraph")).toBe("Paragraph");
    expect(blockLabel("button")).toBe("Button");
  });
});

describe("errorUnder", () => {
  it("finds an error at the path or on one of its items", () => {
    const errors = {
      "audience.excludeEmails.2": "Enter valid email addresses",
    };
    expect(errorUnder(errors, "audience.excludeEmails")).toBe(
      "Enter valid email addresses",
    );
    expect(errorUnder(errors, "audience.includeEmails")).toBeUndefined();
  });
});

describe("toDateTimeLocalValue", () => {
  it("gives the local wall-clock time a datetime-local input expects", () => {
    const iso = "2026-12-24T09:30:00.000Z";
    const date = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, "0");
    expect(toDateTimeLocalValue(iso)).toBe(
      `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`,
    );
  });
});

describe("audienceLabel", () => {
  it("names a base group, and falls back to the raw value", () => {
    expect(audienceLabel("campaign_owners")).toBe("Campaign owners");
    expect(audienceLabel("specific_people")).toBe("Specific people");
    expect(audienceLabel("retired_group")).toBe("retired_group");
  });
});
