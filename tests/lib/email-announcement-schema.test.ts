/**
 * @jest-environment node
 */
import {
  announcementErrors,
  announcementSchema,
  BLOCKS_MAX,
  TITLE_MAX,
} from "@/lib/schemas/email-announcement.schema";
import { spec } from "../helpers/audience";

const paragraph = { id: "p1", type: "paragraph", text: "Hi {first_name}," };

const valid = {
  audience: spec(),
  title: "Hello",
  blocks: [paragraph],
  sendAt: "",
  sendLater: false,
};

const errorsOf = (input: object) => {
  const result = announcementSchema.safeParse(input);
  return result.success ? {} : announcementErrors(result.error.issues);
};

const inHours = (hours: number) =>
  new Date(Date.now() + hours * 3_600_000).toISOString();

describe("announcementSchema", () => {
  it("accepts a plain send-now announcement", () => {
    expect(announcementSchema.safeParse(valid).success).toBe(true);
  });

  it("accepts every block type together", () => {
    expect(
      announcementSchema.safeParse({
        ...valid,
        blocks: [
          { id: "h", type: "heading", text: "News for {full_name}" },
          paragraph,
          {
            id: "i",
            type: "image",
            key: "uploads/emails/u1/images/a.png",
            alt: "A photo",
            href: "/causes",
          },
          { id: "b1", type: "button", label: "Give", url: "/causes" },
          {
            id: "b2",
            type: "button",
            label: "Read more",
            url: "https://blog.refreeg.com/post",
          },
        ],
      }).success,
    ).toBe(true);
  });

  it("accepts a future schedule", () => {
    expect(
      announcementSchema.safeParse({
        ...valid,
        sendLater: true,
        sendAt: inHours(2),
      }).success,
    ).toBe(true);
  });

  it("rejects an unknown audience", () => {
    expect(
      errorsOf({ ...valid, audience: { ...spec(), base: "everyone" } })[
        "audience.base"
      ],
    ).toBe("Choose who gets this");
  });

  it("reports audience filter problems under their own field", () => {
    expect(
      errorsOf({
        ...valid,
        audience: spec({
          filters: { joinedFrom: "2026-05-01", joinedTo: "2026-01-01" },
        }),
      })["audience.filters.joinedTo"],
    ).toBe("End date must be on or after the start date");
  });

  it("requires a subject and caps its length", () => {
    expect(errorsOf({ ...valid, title: "   " }).title).toBe("Add a subject");
    expect(
      errorsOf({ ...valid, title: "x".repeat(TITLE_MAX + 1) }).title,
    ).toMatch(/under 120/);
  });

  it("needs at least one heading or paragraph", () => {
    expect(
      errorsOf({
        ...valid,
        blocks: [{ id: "b", type: "button", label: "Go", url: "/causes" }],
      }).blocks,
    ).toBe("Add some text");
  });

  it("caps the number of blocks", () => {
    const blocks = Array.from({ length: BLOCKS_MAX + 1 }, (_, i) => ({
      ...paragraph,
      id: `p${i}`,
    }));
    expect(errorsOf({ ...valid, blocks }).blocks).toMatch(/at most/);
  });

  it("keys block errors by their full path", () => {
    expect(
      errorsOf({
        ...valid,
        blocks: [paragraph, { id: "b", type: "button", label: "", url: "/x" }],
      })["blocks.1.label"],
    ).toBe("Add button text");
  });

  it("refuses unknown merge tags so typos never reach users", () => {
    expect(
      errorsOf({
        ...valid,
        blocks: [{ ...paragraph, text: "Hi {frist_name}" }],
      })["blocks.0.text"],
    ).toBe("Unknown tag {frist_name}");
    expect(errorsOf({ ...valid, title: "For {nope}" }).title).toBe(
      "Unknown tag {nope}",
    );
  });

  it("only takes https links or RefreeG paths for buttons", () => {
    const withUrl = (url: string) =>
      errorsOf({
        ...valid,
        blocks: [paragraph, { id: "b", type: "button", label: "Go", url }],
      })["blocks.1.url"];
    expect(withUrl("javascript:alert(1)")).toBeDefined();
    expect(withUrl("http://example.com")).toBeDefined();
    expect(withUrl("//evil.example")).toBeDefined();
    expect(withUrl("https://example.com/a")).toBeUndefined();
    expect(withUrl("/dashboard")).toBeUndefined();
  });

  it("only takes images uploaded for email", () => {
    expect(
      errorsOf({
        ...valid,
        blocks: [
          paragraph,
          {
            id: "i",
            type: "image",
            key: "uploads/kyc/u/a.png",
            alt: "x",
            href: "",
          },
        ],
      })["blocks.1.key"],
    ).toBe("Upload an image");
  });

  it("asks for a time when Schedule is chosen without one", () => {
    expect(errorsOf({ ...valid, sendLater: true, sendAt: "" }).sendAt).toBe(
      "Pick a time to send",
    );
  });

  it("rejects a past or unreadable time", () => {
    expect(
      errorsOf({ ...valid, sendLater: true, sendAt: inHours(-1) }).sendAt,
    ).toBe("Pick a time in the future");
    expect(errorsOf({ ...valid, sendLater: true, sendAt: "soon" }).sendAt).toBe(
      "Pick a time in the future",
    );
  });

  it("treats a missing sendLater as send now", () => {
    const { sendLater: _omit, ...withoutFlag } = valid;
    expect(announcementSchema.safeParse(withoutFlag).success).toBe(true);
  });
});
