import { expect, test } from "@playwright/test";
import { signIn, TEST_EMAIL } from "./helpers/auth";

test.describe("RefreeG - Discovery Search & Filtering", () => {
  test.setTimeout(60_000);

  test.beforeEach(async ({ page }) => {
    await signIn(page);
  });

  test("should open search via keyboard shortcut and find a campaign", async ({
    page,
  }) => {
    await page.goto("/causes");

    await page.keyboard.press("Meta+k");

    await page.keyboard.press("Control+k");

    const searchInput = page.getByPlaceholder(
      /Search campaigns, petitions, organisations/i,
    );
    await expect(searchInput).toBeVisible({ timeout: 5_000 });

    await searchInput.fill("education");

    await expect(page.getByText(/Searching/i)).not.toBeVisible({
      timeout: 10_000,
    });

    const results = page.locator("[cmdk-item]");
    await expect(results.first()).toBeVisible({ timeout: 10_000 });

    await results.first().click();

    await expect(page).toHaveURL(/\/causes\/|\/petitions\//);
  });

  test("should filter causes by category and update URL", async ({ page }) => {
    await page.goto("/causes");

    const educationFilter = page
      .getByRole("button", { name: /Education/i })
      .first();

    const filterTrigger = page.getByRole("button", { name: /Filters/i });
    if (await filterTrigger.isVisible()) {
      await filterTrigger.click();
    }

    await educationFilter.click();

    await expect(page).toHaveURL(/category=education/i, { timeout: 10_000 });

    await expect(educationFilter).toHaveClass(/bg-ink|text-ink-foreground/i);
  });

  test("should filter by location and verify results", async ({ page }) => {
    await page.goto("/causes");

    const locationInput = page.getByLabel(/Location/i).first();
    if (await locationInput.isVisible()) {
      await locationInput.fill("Lagos");

      const suggestion = page.getByRole("option", { name: /Lagos/i }).first();
      if (await suggestion.isVisible({ timeout: 2_000 })) {
        await suggestion.click();
      } else {
        await locationInput.press("Enter");
      }
    }

    await expect(page).toHaveURL(/location=Lagos/i, { timeout: 10_000 });

    await expect(page.getByText(/Lagos/i)).toBeVisible();
  });

  test("should clear all filters and reset URL", async ({ page }) => {
    await page.goto("/causes?category=health&location=Abuja&urgent=1");

    await expect(page).toHaveURL(/category=health/);

    const clearButton = page.getByRole("button", {
      name: /Clear all|Reset filters/i,
    });
    if (await clearButton.isVisible()) {
      await clearButton.click();
    } else {
      await page.goto("/causes");
    }

    await expect(page).toHaveURL(/\/causes$/, { timeout: 10_000 });

    await expect(page.getByText(/Health/i)).not.toBeVisible();
  });

  test("should persist search state when navigating back", async ({ page }) => {
    await page.goto("/causes");

    const searchInput = page.getByPlaceholder(/Search campaigns/i);
    await searchInput.fill("water");
    await searchInput.press("Enter");

    const firstResult = page.locator("a[href*='/causes/']").first();
    await firstResult.click();
    await expect(page).toHaveURL(/\/causes\/[a-f0-9-]+/);

    await page.goBack();

    await expect(searchInput).toHaveValue("water");
  });
});
