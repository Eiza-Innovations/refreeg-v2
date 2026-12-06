import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { signIn, TEST_EMAIL } from "./helpers/auth";

const prisma = new PrismaClient();

const SUITE_TAG = `E2E Profile ${Date.now().toString().slice(-6)}`;
const PHONE = "08012345678";

async function loadTestUser() {
  const user = await prisma.user.findUnique({
    where: { email: TEST_EMAIL },
    select: {
      id: true,
      fullName: true,
      displayName: true,
      phone: true,
      location: true,
      username: true,
      donationPreference: true,
      interests: true,
      bio: true,
      gender: true,
    },
  });
  if (!user) throw new Error(`Test user not found: ${TEST_EMAIL}`);
  return user;
}

async function openMyProfile(page: Page) {
  await page.goto("/dashboard", {
    waitUntil: "domcontentloaded",
    timeout: 60_000,
  });

  const myProfileNav = page
    .locator('a[href="/dashboard/profile"]')
    .filter({ hasText: /My profile/i })
    .first();

  if (await myProfileNav.isVisible({ timeout: 5_000 }).catch(() => false)) {
    await myProfileNav.click();
  } else {
    const menu = page
      .getByRole("button", { name: /open.*(nav|menu)|menu|toggle/i })
      .first();
    if (await menu.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await menu.click();
      await page.waitForTimeout(400);
    }
    await page
      .locator('a[href="/dashboard/profile"]')
      .filter({ hasText: /My profile/i })
      .first()
      .click({ timeout: 10_000 });
  }

  await expect(page).toHaveURL(/\/dashboard\/profile$/, {
    timeout: 30_000,
  });
}

test.describe("Profile overview and edit", () => {
  test.describe.configure({ mode: "serial" });
  test.setTimeout(240_000);

  let original: Awaited<ReturnType<typeof loadTestUser>>;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    original = await loadTestUser();
    page = await browser.newPage();
    page.on("pageerror", (error) =>
      console.error("[browser page error]", error.message),
    );
    await signIn(page);
  });

  test.afterAll(async () => {
    try {
      await page?.close();
    } catch {}
    try {
      if (original?.id) {
        await prisma.user.update({
          where: { id: original.id },
          data: {
            fullName: original.fullName,
            displayName: original.displayName,
            phone: original.phone,
            location: original.location,
            donationPreference: original.donationPreference ?? "named",
            interests: original.interests ?? [],
            bio: original.bio,
            gender: original.gender,
          },
        });
      }
    } finally {
      await prisma.$disconnect();
    }
  });

  test("1) My profile nav opens /dashboard/profile", async () => {
    await openMyProfile(page);
    await expect(
      page.getByRole("heading", { name: /Edit profile/i }),
    ).toHaveCount(0);
    await expect(page.getByText("Personal details")).toBeVisible();
    await expect(page.getByText("How you appear when you give")).toBeVisible();
    await expect(page.getByText("Contact")).toBeVisible();
  });

  test("2) Legacy /dashboard/settings/profile redirects to the edit page", async () => {
    await page.goto("/dashboard/settings/profile?error=profile_incomplete", {
      waitUntil: "domcontentloaded",
      timeout: 60_000,
    });
    await expect(page).toHaveURL(
      /\/dashboard\/profile\/edit\?error=profile_incomplete/,
      { timeout: 30_000 },
    );
    await expect(
      page.getByRole("heading", { name: /^Edit profile$/i }),
    ).toBeVisible({ timeout: 30_000 });
  });

  test("3) Overview shows core cards and the giving appearance section", async () => {
    await openMyProfile(page);

    await expect(page.getByText("Full name")).toBeVisible();
    await expect(page.getByText("Display name")).toBeVisible();
    await expect(page.getByText("Account type")).toBeVisible();
    await expect(page.getByText("Campaigns backed").first()).toBeVisible();
    await expect(page.getByText("Total amount given")).toBeVisible();
    await expect(page.getByText("Petitions signed")).toBeVisible();
    await expect(page.getByText("Your interests")).toBeVisible();

    const anonymousOption = page
      .getByRole("button", { name: /Anonymous/i })
      .filter({ hasText: /recipient still gets a receipt/i });
    await expect(anonymousOption).toBeVisible();

    await expect(
      page.getByRole("link", { name: /Edit profile/i }).first(),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /See public view/i }),
    ).toBeVisible();
  });

  test("4) Edit fields, save, and persist after reload + DB check", async () => {
    const fullName = `${SUITE_TAG} User`;
    const displayName = `${SUITE_TAG} D.`;
    const location = `Lagos-${SUITE_TAG.slice(-4)}`;
    const bio = `Bio ${SUITE_TAG}`;

    await page.goto("/dashboard/profile/edit", {
      waitUntil: "domcontentloaded",
      timeout: 60_000,
    });
    await expect(
      page.getByRole("heading", { name: /^Edit profile$/i }),
    ).toBeVisible({ timeout: 30_000 });

    await page.locator("input#full_name").fill(fullName);
    await page.locator("input#display_name").fill(displayName);
    await page.locator("input#phone").fill(PHONE);
    await page.locator("input#location").fill(location);
    await page.locator("textarea#bio").fill(bio);

    await page.getByRole("button", { name: /^Save changes$/i }).click();

    await expect(page).toHaveURL(/\/dashboard\/profile$/, {
      timeout: 30_000,
    });
    await expect(page.getByText(/Profile updated/i).first()).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText(fullName).first()).toBeVisible();
    await expect(page.getByText(displayName).first()).toBeVisible();
    await expect(page.getByText(PHONE).first()).toBeVisible();
    await expect(page.getByText(location).first()).toBeVisible();

    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.getByText(fullName).first()).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText(bio).first()).toBeVisible();

    const saved = await prisma.user.findUnique({
      where: { email: TEST_EMAIL },
      select: {
        fullName: true,
        displayName: true,
        phone: true,
        location: true,
        bio: true,
      },
    });
    expect(saved?.fullName).toBe(fullName);
    expect(saved?.displayName).toBe(displayName);
    expect(saved?.phone).toBe(PHONE);
    expect(saved?.location).toBe(location);
    expect(saved?.bio).toBe(bio);
  });

  test("5) Rejects invalid phone and stays on the edit page", async () => {
    await page.goto("/dashboard/profile/edit", {
      waitUntil: "domcontentloaded",
      timeout: 60_000,
    });
    await expect(
      page.getByRole("heading", { name: /^Edit profile$/i }),
    ).toBeVisible({ timeout: 30_000 });

    await page.locator("input#phone").fill("12345");
    await page.getByRole("button", { name: /^Save changes$/i }).click();

    await expect(page.getByText(/valid Nigerian phone number/i)).toBeVisible({
      timeout: 10_000,
    });
    await expect(page).toHaveURL(/\/dashboard\/profile\/edit/);
    await expect(page.getByText(/Profile updated/i)).toHaveCount(0);
  });

  test("6) Cancel returns to the overview without saving", async () => {
    await page.goto("/dashboard/profile/edit", {
      waitUntil: "domcontentloaded",
      timeout: 60_000,
    });
    await expect(
      page.getByRole("heading", { name: /^Edit profile$/i }),
    ).toBeVisible({ timeout: 30_000 });

    await page
      .locator("input#location")
      .fill(`NotSaved-${SUITE_TAG.slice(-4)}`);
    await page.getByRole("button", { name: /^Cancel$/i }).click();

    await expect(page).toHaveURL(/\/dashboard\/profile$/, {
      timeout: 30_000,
    });
    await expect(page.getByText(`NotSaved-${SUITE_TAG.slice(-4)}`)).toHaveCount(
      0,
    );
  });

  test("7) Switch giving appearance to anonymous and persist", async () => {
    await openMyProfile(page);

    const anonymousOption = page
      .getByRole("button", { name: /Anonymous/i })
      .filter({ hasText: /recipient still gets a receipt/i });
    await anonymousOption.click();
    await expect(page.getByText(/Profile updated/i).first()).toBeVisible({
      timeout: 30_000,
    });

    const saved = await prisma.user.findUnique({
      where: { email: TEST_EMAIL },
      select: { donationPreference: true },
    });
    expect(saved?.donationPreference).toBe("anonymous");

    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(
      page
        .getByRole("button", { name: /Anonymous/i })
        .filter({ hasText: /recipient still gets a receipt/i })
        .locator("svg")
        .first(),
    ).toBeVisible();
  });

  test("8) Switch appearance back to named and persist", async () => {
    await openMyProfile(page);

    const namedOption = page
      .getByRole("button", { name: new RegExp(original.displayName ?? ".*") })
      .filter({ hasText: /public display name/i })
      .first();
    await namedOption.click();
    await expect(page.getByText(/Profile updated/i).first()).toBeVisible({
      timeout: 30_000,
    });

    const saved = await prisma.user.findUnique({
      where: { email: TEST_EMAIL },
      select: { donationPreference: true },
    });
    expect(saved?.donationPreference).toBe("named");
  });

  test("9) Settings no longer lists Profile; account page hosts email change", async () => {
    await page.goto("/dashboard/settings", {
      waitUntil: "domcontentloaded",
      timeout: 60_000,
    });
    await expect(
      page.getByRole("heading", { name: /^Settings$/i }),
    ).toBeVisible({ timeout: 30_000 });

    await expect(
      page.locator('a[href="/dashboard/settings/profile"]').first(),
    ).toHaveCount(0);

    await page.goto("/dashboard/settings/account", {
      waitUntil: "domcontentloaded",
      timeout: 60_000,
    });
    await page
      .getByRole("button", { name: /^Change$/i })
      .first()
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    await expect(
      dialog.getByRole("heading", { name: /Change your email/i }),
    ).toBeVisible();
    await expect(dialog.getByText(/New email/i)).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: /Send the confirmation/i }),
    ).toBeVisible();
  });
});
