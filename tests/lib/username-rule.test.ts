import { usernameSchema } from "@/lib/schemas/onboarding-profile.schema";
import { suggestUsername } from "@/utils/username";

const check = (value: string) => {
  const result = usernameSchema.safeParse(value);
  return result.success ? null : result.error.issues[0].message;
};

const tooShort = "Username must be at least 3 characters";
const tooLong = "Username must be 30 characters or fewer";
const badCharacters =
  "Username can only contain letters, numbers, and underscores";

describe("usernameSchema", () => {
  it.each([
    ["3 characters", "abc"],
    ["30 characters", "a".repeat(30)],
    ["capitals", "Ada_Obi"],
    ["digits and underscores", "_123_"],
    ["30 characters padded with spaces", `  ${"a".repeat(30)}  `],
  ])("accepts %s", (_label, value) => {
    expect(check(value)).toBeNull();
  });

  it.each([
    ["empty", "", "Username is required"],
    ["only spaces", "   ", "Username is required"],
    ["2 characters", "ab", tooShort],
    ["31 characters", "a".repeat(31), tooLong],
    ["200 characters", "a".repeat(200), tooLong],
    ["a space inside", "ada obi", badCharacters],
    ["a hyphen", "ada-obi", badCharacters],
    ["a dot", "ada.obi", badCharacters],
    ["an accented letter", "adé_obi", badCharacters],
    ["an emoji", "ada🎉", badCharacters],
  ])("rejects %s", (_label, value, message) => {
    expect(check(value)).toBe(message);
  });
});

describe("suggestUsername", () => {
  it.each([
    ["two long names", null, "Oluwadamilarelongname Adebayo-Ogunleyesson"],
    ["one long name", null, "a".repeat(50)],
    ["many names", null, "Ada Chukwuemekanwannebuike Obiageliaku Eze"],
    ["a long email", `${"b".repeat(64)}@example.com`, null],
    ["a one-letter name", null, "A"],
    ["a non-Latin name", null, "Ὀδυσσεύς Ὅμηρος"],
    ["nothing", null, null],
  ])("stays within the rule for %s", (_label, email, fullName) => {
    expect(check(suggestUsername(email, fullName))).toBeNull();
  });

  it("keeps the numeric suffix when it shortens a name", () => {
    const username = suggestUsername(null, "a".repeat(50));
    expect(username).toMatch(/^a{26}_\d{3}$/);
  });
});
