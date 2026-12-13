import Flutterwave from "@/services/flutterwave";
import axios from "axios";

jest.mock("@/lib/payments/payment-intents", () => ({
  clearDonorDetails: jest.fn(),
  savePaymentIntent: jest.fn(),
  restorePaymentMetadata: jest.fn(async (_reference, metadata) => metadata),
}));

jest.mock("axios");
const mockedAxios = axios as jest.Mocked<typeof axios>;

const mockAxiosInstance = {
  post: jest.fn(),
  get: jest.fn(),
};

// @ts-ignore
mockedAxios.create.mockReturnValue(mockAxiosInstance);

Flutterwave.api = mockAxiosInstance as any;

describe("Flutterwave Service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("initializeTransaction", () => {
    it("should call flutterwave payments endpoint and map the response", async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({
        data: {
          data: {
            link: "https://checkout.flutterwave.com/v3/hosted/pay/123",
          },
        },
      });

      const data = {
        amount: 1000,
        serviceFee: 15,
        tipAmount: 0,
        email: "test@example.com",
        causeId: "cause_1",
        full_name: "Test User",
        message: "Hello",
        isAnonymous: false,
        subaccounts: [{ subaccount: "RS_123", share: 100000 }],
      };

      const result = await Flutterwave.initializeTransaction(data);

      expect(mockAxiosInstance.post).toHaveBeenCalledWith(
        "/payments",
        expect.objectContaining({
          amount: 1015,
          currency: "NGN",
          customer: {
            email: "test@example.com",
            name: "Test User",
          },
          subaccounts: [
            {
              id: "RS_123",
              transaction_charge_type: "flat",
              transaction_charge: 15,
            },
          ],
        }),
      );
      expect(result.authorization_url).toBe(
        "https://checkout.flutterwave.com/v3/hosted/pay/123",
      );
      expect(result.reference).toContain("flw_");
    });

    it("includes serviceFee, grossed-up providerFee, and tip in flat transaction_charge split", async () => {
      const originalFee = process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE;
      process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE = "2";
      mockAxiosInstance.post.mockResolvedValueOnce({
        data: {
          data: {
            link: "https://checkout.flutterwave.com/v3/hosted/pay/split",
          },
        },
      });

      try {
        await Flutterwave.initializeTransaction({
          amount: 10_000,
          serviceFee: undefined as unknown as number,
          tipAmount: 10,
          email: "donor@example.com",
          causeId: "cause_1",
          full_name: "Chioma Godwin",
          message: "",
          isAnonymous: false,
          subaccounts: [{ subaccount: "RS_123", share: 100000 }],
        });

        expect(mockAxiosInstance.post).toHaveBeenCalledWith(
          "/payments",
          expect.objectContaining({
            amount: 10_435,
            subaccounts: [
              {
                id: "RS_123",
                transaction_charge_type: "flat",
                transaction_charge: 435,
              },
            ],
          }),
        );
      } finally {
        if (originalFee === undefined) {
          delete process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE;
        } else {
          process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE = originalFee;
        }
      }
    });
    it.each([
      ["true", 10_210, 210, "customer"],
      [undefined, 10_435, 435, "merchant"],
    ])(
      "with NEXT_PUBLIC_FLUTTERWAVE_CUSTOMER_BORNE_FEES=%s sends amount %s, flat charge %s and meta.fee_bearer %s",
      async (flag, expectedAmount, expectedCharge, expectedBearer) => {
        const originalFee = process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE;
        const originalFlag =
          process.env.NEXT_PUBLIC_FLUTTERWAVE_CUSTOMER_BORNE_FEES;
        process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE = "2";
        if (flag === undefined) {
          delete process.env.NEXT_PUBLIC_FLUTTERWAVE_CUSTOMER_BORNE_FEES;
        } else {
          process.env.NEXT_PUBLIC_FLUTTERWAVE_CUSTOMER_BORNE_FEES = flag;
        }
        mockAxiosInstance.post.mockResolvedValueOnce({
          data: {
            data: {
              link: "https://checkout.flutterwave.com/v3/hosted/pay/bearer",
            },
          },
        });

        try {
          await Flutterwave.initializeTransaction({
            amount: 10_000,
            serviceFee: undefined as unknown as number,
            tipAmount: 10,
            email: "donor@example.com",
            causeId: "cause_1",
            full_name: "Chioma Godwin",
            message: "",
            isAnonymous: false,
            subaccounts: [{ subaccount: "RS_123", share: 100000 }],
          });

          expect(mockAxiosInstance.post).toHaveBeenCalledWith(
            "/payments",
            expect.objectContaining({
              amount: expectedAmount,
              subaccounts: [
                {
                  id: "RS_123",
                  transaction_charge_type: "flat",
                  transaction_charge: expectedCharge,
                },
              ],
              meta: expect.objectContaining({
                fee_policy: "independent-v1",
                fee_bearer: expectedBearer,
              }),
            }),
          );
        } finally {
          if (originalFee === undefined) {
            delete process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE;
          } else {
            process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE = originalFee;
          }
          if (originalFlag === undefined) {
            delete process.env.NEXT_PUBLIC_FLUTTERWAVE_CUSTOMER_BORNE_FEES;
          } else {
            process.env.NEXT_PUBLIC_FLUTTERWAVE_CUSTOMER_BORNE_FEES =
              originalFlag;
          }
        }
      },
    );
  });

  describe("verifyTransaction", () => {
    it("should return true if status is successful", async () => {
      mockAxiosInstance.get.mockResolvedValueOnce({
        data: { data: { status: "successful" } },
      });

      const result = await Flutterwave.verifyTransaction("12345");

      expect(mockAxiosInstance.get).toHaveBeenCalledWith(
        "/transactions/12345/verify",
      );
      expect(result).toBe(true);
    });
  });

  describe("verifyByReferenceFull", () => {
    it("encodes the reference and returns the transaction", async () => {
      mockAxiosInstance.get.mockResolvedValueOnce({
        data: { data: { status: "successful", id: 9 } },
      });

      const result = await Flutterwave.verifyByReferenceFull("flw 1&2");

      expect(mockAxiosInstance.get).toHaveBeenCalledWith(
        "/transactions/verify_by_reference?tx_ref=flw%201%262",
      );
      expect(result).toEqual({ status: "successful", id: 9 });
    });

    it.each([400, 404])(
      "returns null when Flutterwave answers %s",
      async (status) => {
        mockAxiosInstance.get.mockRejectedValueOnce({
          response: { status, data: { message: "No transaction" } },
          message: `Request failed with status code ${status}`,
        });

        await expect(
          Flutterwave.verifyByReferenceFull("flw_cancelled"),
        ).resolves.toBeNull();
      },
    );

    it("rethrows a 401", async () => {
      const error = {
        response: { status: 401 },
        message: "Request failed with status code 401",
      };
      mockAxiosInstance.get.mockRejectedValueOnce(error);

      await expect(
        Flutterwave.verifyByReferenceFull("flw_cancelled"),
      ).rejects.toBe(error);
    });

    it("rethrows a network failure", async () => {
      const error = new Error("Network Error");
      mockAxiosInstance.get.mockRejectedValueOnce(error);

      await expect(
        Flutterwave.verifyByReferenceFull("flw_cancelled"),
      ).rejects.toBe(error);
    });
  });

  describe("createSubaccount", () => {
    const originalSupportPhone = process.env.REFREEG_SUPPORT_PHONE;

    beforeEach(() => {
      delete process.env.REFREEG_SUPPORT_PHONE;
    });

    afterEach(() => {
      jest.restoreAllMocks();
      if (originalSupportPhone === undefined) {
        delete process.env.REFREEG_SUPPORT_PHONE;
      } else {
        process.env.REFREEG_SUPPORT_PHONE = originalSupportPhone;
      }
    });

    it("should call subaccounts endpoint with required Flutterwave v3 fields", async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({
        data: { data: { subaccount_id: "RS_456" } },
      });

      const result = await Flutterwave.createSubaccount({
        account_number: "0690000031",
        bank_code: "044",
        business_name: "Test Cause",
        percentage_charge: 0,
      });

      expect(mockAxiosInstance.post).toHaveBeenCalledWith("/subaccounts", {
        account_bank: "044",
        account_number: "0690000031",
        business_name: "Test Cause",
        business_email: "no-reply@refreeg.com",
        business_mobile: "08000000000",
        business_contact_mobile: "08000000000",
        country: "NG",
        split_type: "percentage",
        split_value: 0.02,
      });
      expect(result.subaccount_id).toBe("RS_456");
    });

    it.each([
      ["999992", "100004", "OPay Creator"],
      ["999991", "100033", "PalmPay Creator"],
    ])(
      "maps Paystack bank code %s -> %s and forwards business_mobile",
      async (inputBankCode, expectedBankCode, businessName) => {
        mockAxiosInstance.post.mockResolvedValueOnce({
          data: { data: { subaccount_id: `RS_${expectedBankCode}` } },
        });

        const result = await Flutterwave.createSubaccount({
          account_number: "8012345678",
          bank_code: inputBankCode,
          business_name: businessName,
          business_mobile: "08012345678",
          percentage_charge: 0,
        });

        expect(mockAxiosInstance.post).toHaveBeenCalledWith("/subaccounts", {
          account_bank: expectedBankCode,
          account_number: "8012345678",
          business_name: businessName,
          business_email: "no-reply@refreeg.com",
          business_mobile: "08012345678",
          business_contact_mobile: "08012345678",
          country: "NG",
          split_type: "percentage",
          split_value: 0.02,
        });
        expect(result.subaccount_id).toBe(`RS_${expectedBankCode}`);
      },
    );

    it("rejects when Flutterwave omits subaccount_id and id instead of returning 'undefined'", async () => {
      jest.spyOn(console, "error").mockImplementation(() => {});
      mockAxiosInstance.post.mockResolvedValueOnce({
        data: { data: {} },
      });

      await expect(
        Flutterwave.createSubaccount({
          account_number: "0690000031",
          bank_code: "044",
          business_name: "Test Cause",
          percentage_charge: 0,
        }),
      ).rejects.toThrow("Flutterwave response missing subaccount_id");
    });

    it("avoids cross-bank account collisions when recovering an existing subaccount", async () => {
      jest.spyOn(console, "error").mockImplementation(() => {});
      jest.spyOn(console, "warn").mockImplementation(() => {});

      mockAxiosInstance.post.mockRejectedValueOnce({
        response: {
          data: {
            message:
              "A subaccount with the account number and bank already exists.",
          },
        },
      });
      mockAxiosInstance.get.mockResolvedValueOnce({
        data: {
          data: [
            {
              account_number: "8012345678",
              account_bank: "100033",
              subaccount_id: "RS_palmpay",
            },
            {
              account_number: "8012345678",
              account_bank: "100004",
              subaccount_id: "RS_opay",
            },
          ],
        },
      });

      const result = await Flutterwave.createSubaccount({
        account_number: "8012345678",
        bank_code: "999992",
        business_name: "OPay Creator",
        percentage_charge: 0,
      });

      expect(result.subaccount_id).toBe("RS_opay");
    });

    it("recovers an existing subaccount when the account number differs by spaces or leading zeros", async () => {
      const errorSpy = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});
      const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});

      mockAxiosInstance.post.mockRejectedValueOnce({
        response: {
          data: {
            message:
              "A subaccount with the account number and bank already exists.",
          },
        },
      });
      mockAxiosInstance.get.mockResolvedValueOnce({
        data: {
          data: [{ account_number: "123456789", subaccount_id: "RS_existing" }],
        },
      });

      const result = await Flutterwave.createSubaccount({
        account_number: " 0123456789",
        bank_code: "044",
        business_name: "Test Cause",
        percentage_charge: 0,
      });

      expect(result).toEqual({
        subaccount_id: "RS_existing",
        account_number: " 0123456789",
      });
      expect(mockAxiosInstance.get).toHaveBeenCalledWith(
        "/subaccounts?limit=100&page=1",
      );
      expect(errorSpy).not.toHaveBeenCalled();
      expect(warnSpy).not.toHaveBeenCalled();
    });

    it("warns only when an existing subaccount cannot be recovered", async () => {
      const errorSpy = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});
      const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});

      mockAxiosInstance.post.mockRejectedValueOnce({
        response: {
          data: {
            message:
              "A subaccount with the account number and bank already exists.",
          },
        },
      });
      mockAxiosInstance.get.mockResolvedValueOnce({
        data: {
          data: [{ account_number: "9999999999", subaccount_id: "RS_other" }],
        },
      });

      await expect(
        Flutterwave.createSubaccount({
          account_number: " 0123456789",
          bank_code: "044",
          business_name: "Test Cause",
          percentage_charge: 0,
        }),
      ).rejects.toBeTruthy();

      expect(warnSpy).toHaveBeenCalled();
      expect(errorSpy).not.toHaveBeenCalled();
    });
  });
});
