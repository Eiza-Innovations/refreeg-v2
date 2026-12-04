/**
 * @jest-environment node
 */
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("next/server", () => ({ after: (task: () => unknown) => task() }));
jest.mock("next/headers", () => ({ headers: jest.fn() }));
jest.mock("@/lib/auth/auth", () => ({ auth: jest.fn() }));
jest.mock("@/lib/petitions/create-signature", () => ({
  createSignature: jest.fn(),
}));
jest.mock("@/lib/petitions/signed-email", () => ({
  sendPetitionSignedEmail: jest.fn().mockResolvedValue(undefined),
}));

import { headers } from "next/headers";
import { auth } from "@/lib/auth/auth";
import { signPetitionQuick } from "@/actions/petitions/sign-petition-actions";
import { createSignature } from "@/lib/petitions/create-signature";
import { sendPetitionSignedEmail } from "@/lib/petitions/signed-email";

const mockCreate = createSignature as jest.Mock;
const input = {
  petitionId: "petition-1",
  name: "Jane",
  email: "jane@test.com",
  message: "",
  isAnonymous: false,
};
const visitFrom = (ip: string) =>
  (headers as jest.Mock).mockResolvedValue(new Headers({ "x-real-ip": ip }));

beforeEach(() => {
  jest.clearAllMocks();
  (auth as jest.Mock).mockResolvedValue({ user: { id: "session-user" } });
  mockCreate.mockResolvedValue({ id: "sig-1" });
  visitFrom("10.0.0.1");
});

describe("signPetitionQuick", () => {
  it("takes the user from the session and thanks the signer", async () => {
    await signPetitionQuick({ ...input, userId: "forged" } as never);

    expect(mockCreate.mock.calls[0][1]).toBe("session-user");
    expect(sendPetitionSignedEmail).toHaveBeenCalledWith(
      "petition-1",
      expect.objectContaining({ email: "jane@test.com" }),
    );
  });

  it("sends no email when signing is refused", async () => {
    mockCreate.mockRejectedValue(
      new Error("You have already signed this petition"),
    );

    const result = await signPetitionQuick(input);

    expect(result.error).toBe("You have already signed this petition");
    expect(sendPetitionSignedEmail).not.toHaveBeenCalled();
  });

  it("limits repeated signing from one visitor", async () => {
    visitFrom("10.0.0.2");
    for (let call = 0; call < 15; call++) await signPetitionQuick(input);

    const result = await signPetitionQuick(input);

    expect(result.error).toMatch(/Too many requests/);
    expect(mockCreate).toHaveBeenCalledTimes(15);
  });
});
