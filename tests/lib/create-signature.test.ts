/**
 * @jest-environment node
 */
jest.mock("@/lib/prisma", () => ({
  prisma: {
    signatures: {
      findFirst: jest.fn(),
      create: jest.fn(),
      aggregate: jest.fn().mockResolvedValue({ _sum: { amount: 1 } }),
    },
    petitions: { findUnique: jest.fn() },
    $queryRaw: jest.fn(),
  },
}));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { createSignature } from "@/lib/petitions/create-signature";

const db = prisma as any;
const PETITION = "550e8400-e29b-41d4-a716-446655440000";
const signer = {
  name: "Second Name",
  email: "  Jane@Test.com ",
  isAnonymous: false,
};

beforeEach(() => {
  jest.clearAllMocks();
  db.petitions.findUnique.mockResolvedValue({
    status: "approved",
    deleted_at: null,
  });
  db.$queryRaw.mockResolvedValue([]);
  db.signatures.findFirst.mockResolvedValue(null);
  db.signatures.create.mockResolvedValue({
    id: "sig-1",
    amount: 1,
    created_at: new Date("2026-01-15T10:00:00.000Z"),
  });
});

describe("createSignature", () => {
  it("stores the email normalised", async () => {
    await createSignature(PETITION, null, signer);

    expect(db.signatures.create.mock.calls[0][0].data.email).toBe(
      "jane@test.com",
    );
    expect(revalidatePath).toHaveBeenCalledWith(`/petitions/${PETITION}`);
  });

  it("rejects the same email under a different name", async () => {
    db.$queryRaw.mockResolvedValue([{ id: "existing" }]);

    await expect(createSignature(PETITION, null, signer)).rejects.toMatchObject(
      { message: "You have already signed this petition", status: 409 },
    );
    expect(db.$queryRaw.mock.calls[0]).toContain("jane@test.com");
    expect(db.signatures.create).not.toHaveBeenCalled();
  });

  it("rejects a second signature from the same account", async () => {
    db.signatures.findFirst.mockResolvedValue({ id: "existing" });

    await expect(
      createSignature(PETITION, "user-1", signer),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("reports a simultaneous duplicate caught by the database", async () => {
    db.signatures.create.mockRejectedValue({ code: "P2002" });

    await expect(createSignature(PETITION, null, signer)).rejects.toMatchObject(
      { message: "You have already signed this petition", status: 409 },
    );
  });

  it.each([
    { status: "pending", deleted_at: null },
    { status: "approved", deleted_at: new Date() },
    null,
  ])("refuses a petition that is not open: %p", async (petition) => {
    db.petitions.findUnique.mockResolvedValue(petition);

    await expect(createSignature(PETITION, null, signer)).rejects.toMatchObject(
      { status: 403 },
    );
    expect(db.signatures.create).not.toHaveBeenCalled();
  });
});
