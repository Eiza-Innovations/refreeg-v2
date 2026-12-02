/**
 * @jest-environment node
 */
import {
  personalize,
  toPlainText,
  toTemplateBlocks,
  usedMergeTags,
} from "@/lib/email/announcement-content";
import type { EmailBlock } from "@/types/email-types";

const blocks: EmailBlock[] = [
  { id: "h", type: "heading", text: "Hello {first_name}" },
  { id: "p", type: "paragraph", text: "Line one\nYou gave {total_donated}" },
  {
    id: "i",
    type: "image",
    key: "uploads/emails/u/images/a b.png",
    alt: "Photo",
    href: "/causes",
  },
  { id: "b", type: "button", label: "Give", url: "https://x.com/give" },
];

describe("personalize", () => {
  it("fills known tags and leaves anything else untouched", () => {
    expect(personalize("Hi {first_name}, {x}", { first_name: "Ada" })).toBe(
      "Hi Ada, {x}",
    );
  });

  it("never runs template syntax that admins or users type", () => {
    expect(
      personalize("{{constructor}} {first_name}", {
        first_name: "{email}",
        email: "leak@x.com",
      }),
    ).toBe("{{constructor}} {email}");
  });
});

describe("usedMergeTags", () => {
  it("collects tags from the subject and text blocks only", () => {
    expect(usedMergeTags("For {full_name}", blocks)).toEqual(
      new Set(["full_name", "first_name", "total_donated"]),
    );
  });
});

describe("toTemplateBlocks", () => {
  it("shapes each block for the template with absolute links", () => {
    const out = toTemplateBlocks(blocks, {
      first_name: "Ada",
      total_donated: "₦5.00",
    });
    expect(out[0]).toEqual({ heading: "Hello Ada" });
    expect(out[1]).toEqual({ lines: ["Line one", "You gave ₦5.00"] });
    expect(out[2]).toEqual({
      image: {
        src: expect.stringMatching(
          /\/api\/s3\/image\?presentation=raw&key=uploads%2Femails%2Fu%2Fimages%2Fa%20b\.png$/,
        ),
        alt: "Photo",
        href: expect.stringMatching(/^https?:\/\/.+\/causes$/),
      },
    });
    expect(out[3]).toEqual({
      button: { label: "Give", url: "https://x.com/give" },
    });
  });
});

describe("toPlainText", () => {
  it("keeps the text and lists links for clients without HTML", () => {
    const text = toPlainText(blocks, { first_name: "Ada" });
    expect(text).toContain("Hello Ada");
    expect(text).toContain("Give: https://x.com/give");
    expect(text).toMatch(/Photo: https?:\/\/.+\/causes/);
  });
});
