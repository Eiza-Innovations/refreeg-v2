import { withQuery } from "@/lib/auth/with-query";

describe("withQuery", () => {
  it("encodes the values it is given", () => {
    expect(
      withQuery("/auth/signin", { redirect: "/a?b=1&c=2", email: "a+b@c.co" }),
    ).toBe("/auth/signin?redirect=%2Fa%3Fb%3D1%26c%3D2&email=a%2Bb%40c.co");
  });

  it("leaves the path bare when nothing has a value", () => {
    expect(withQuery("/onboarding", { redirect: null, ref: "" })).toBe(
      "/onboarding",
    );
  });
});
