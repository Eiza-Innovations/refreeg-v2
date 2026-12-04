/**
 * @jest-environment node
 */
import { PrismaClient } from "@prisma/client";

jest.mock("@prisma/client", () => ({ PrismaClient: jest.fn() }));

describe("shared Prisma client", () => {
  it("leaves private recovery columns out of cause rows", () => {
    jest.requireActual("@/lib/prisma");

    expect(PrismaClient).toHaveBeenCalledWith(
      expect.objectContaining({
        omit: {
          cause: {
            recovered_owner_email: true,
            recovery_email_sent_at: true,
            reconstruction_note: true,
          },
        },
      }),
    );
  });
});
