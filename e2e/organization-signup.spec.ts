import { expect, test, type Page } from "@playwright/test";

const ORG_SIGNUP = "/auth/signup/organization";

function submit(page: Page) {
  return page
    .getByRole("button", { name: "Create organization account" })
    .click();
}

test.describe("organization signup", () => {
  test.beforeEach(async ({ page }) => {
    page.on("pageerror", (error) =>
      console.error("[browser page error]", error.message),
    );
    page.on("console", (message) => {
      if (message.type() === "error")
        console.error("[browser console]", message.text());
    });
  });

  test("individual signup links to the organization page", async ({ page }) => {
    await page.goto("/auth/signup?redirect=%2Forganization%2Finvitations%2Ft");
    const orgLink = page.getByRole("link", {
      name: "Create an organization account",
    });
    await expect(orgLink).toHaveAttribute("href", /redirect=/);
    await orgLink.click();

    await expect(page).toHaveURL(
      /\/auth\/signup\/organization\?redirect=%2Forganization%2Finvitations%2Ft/,
    );
    await expect(
      page.getByRole("heading", { name: "Create an organization account" }),
    ).toBeVisible();
  });

  test("shows missing-field errors", async ({ page }) => {
    await page.goto(ORG_SIGNUP);
    await submit(page);

    const alerts = page.getByRole("alert");
    await expect(alerts.getByText("Email address is required")).toBeVisible();
    await expect(alerts.getByText("At least 10 characters")).toBeVisible();
    await expect(
      alerts.getByText("Accept the terms and privacy policy to continue."),
    ).toBeVisible();
  });

  test("rejects invalid email and a weak password", async ({ page }) => {
    await page.goto(ORG_SIGNUP);
    await page.locator("#email").fill("invalid-email");
    await page.locator("#password").fill("12345678");
    await page.locator("#confirmPassword").fill("12345678");
    await page.locator("#agreeTerms").click();
    await submit(page);

    const alerts = page.getByRole("alert");
    await expect(alerts.getByText("Enter a valid email address")).toBeVisible();
    await expect(alerts.getByText("At least 10 characters")).toBeVisible();
    await expect(
      page
        .getByRole("list", { name: "Password requirements" })
        .getByText("At least 10 characters"),
    ).toContainText("(not met)");
  });

  test("submits valid details and preserves an invitation redirect", async ({
    page,
  }) => {
    let submittedBody: Record<string, unknown> | undefined;
    await page.route("**/api/auth/register-pending", async (route) => {
      submittedBody = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ message: "OTP sent successfully." }),
      });
    });
    await page.goto(
      `${ORG_SIGNUP}?redirect=%2Forganization%2Finvitations%2Fsample-token`,
    );
    await page.locator("#email").fill("ADMIN@EXAMPLE.ORG");
    await page.locator("#password").fill("Strong!Pass2026");
    await page.locator("#confirmPassword").fill("Strong!Pass2026");
    await page.locator("#agreeTerms").click();
    await submit(page);

    await expect(page).toHaveURL(
      /\/auth\/verify-otp\?email=admin%40example\.org.*redirect=.*type=organization/,
    );
    expect(submittedBody).toMatchObject({
      accountType: "organization",
      email: "admin@example.org",
    });
  });
});
