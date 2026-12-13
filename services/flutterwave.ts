import { ICreateSubaccount, TransactionData } from "@/types";
import axios from "axios";
import { getBaseURL } from "@/lib/utils";
import {
  restorePaymentMetadata,
  savePaymentIntent,
} from "@/lib/payments/payment-intents";
import { PaymentIntentError } from "@/lib/payments/payment-intent-error";
import {
  resolveFlutterwaveFeeBearer,
  resolveProviderChargeSplit,
} from "@/lib/payments/fee-breakdown";
import type {
  FlutterwaveApiErrorShape,
  FlutterwaveSubaccountApiRecord,
} from "@/types/payment-types";

/** Spaces and leading zeros must not hide an existing Flutterwave subaccount. */
export function normalizeAccountNumber(value: unknown): string {
  return String(value ?? "")
    .replace(/\s+/g, "")
    .replace(/^0+/, "");
}

function extractSubaccountId(
  record?: FlutterwaveSubaccountApiRecord | null,
): string | null {
  const rawId = record?.subaccount_id ?? record?.id;
  if (rawId === undefined || rawId === null) return null;
  const trimmed = String(rawId).trim();
  return trimmed.length > 0 ? trimmed : null;
}

const FLUTTERWAVE_SECRET_KEY = process.env.FLUTTERWAVE_SECRET_KEY;

const PAYSTACK_TO_FLUTTERWAVE_BANK_CODES: Record<string, string> = {
  "999992": "100004", // OPay Digital Services Limited
  "999991": "100033", // PalmPay
};

if (!FLUTTERWAVE_SECRET_KEY) {
  console.warn(
    "WARNING: No Flutterwave Secret Key found in environment variables. API calls will fail.",
  );
}

/** Puts our stored metadata back on a verified transaction. */
async function withStoredMeta<T extends { tx_ref?: string; meta?: unknown }>(
  transaction: T | null | undefined,
) {
  if (!transaction?.tx_ref) return transaction ?? null;
  const meta = await restorePaymentMetadata(
    transaction.tx_ref,
    transaction.meta,
  );
  return { ...transaction, meta };
}

const Flutterwave = {
  api: axios.create({
    baseURL: "https://api.flutterwave.com/v3",
    timeout: 15_000,
    headers: {
      Authorization: `Bearer ${FLUTTERWAVE_SECRET_KEY}`,
      "Content-Type": "application/json",
    },
  }),

  initializeTransaction: async function (data: TransactionData) {
    try {
      if (!Number.isFinite(data.amount) || data.amount <= 0) {
        throw new Error(
          "Missing required fields for transaction initialization",
        );
      }
      const baseUrl = await getBaseURL();
      const feeBearer = resolveFlutterwaveFeeBearer();
      const split = resolveProviderChargeSplit(
        { ...data, flutterwaveFeeBearer: feeBearer },
        "flutterwave",
      );
      const primarySubaccount = data.subaccounts?.find(
        (entry) => entry?.subaccount?.trim().length,
      )?.subaccount;

      const requestData: Record<string, unknown> = {
        tx_ref: `flw_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
        amount: split.totalCharge,
        currency: "NGN",
        redirect_url:
          data.callbackUrl ||
          (data.causeId
            ? `${baseUrl}/causes/${data.causeId}/payment/verify`
            : undefined),
        customer: {
          email: data.email,
          name: data.full_name || data.email,
        },
        customizations: {
          title: "RefreeG Donation",
          description: data.wishlistItemId
            ? "Wishlist gift"
            : `Donation to cause ${data.causeId}`,
        },
        meta: {
          fee_policy: "independent-v1",
          // Lets verification price this transaction the way it was initialized,
          // even if the bearer setting changes while it is in flight.
          fee_bearer: feeBearer,
          is_international: String(split.isInternational),
          amount: data.amount,
          tip_amount: split.tipAmount,
          customer_name: data.full_name || "",
          ...(data.wishlistItemId
            ? { wishlist_item_id: data.wishlistItemId }
            : { cause_id: data.causeId }),
          email: data.email,
          message: data.message || "",
          is_anonymous: String(data.isAnonymous),
          ...(data.referrer_code ? { ref_v1: data.referrer_code } : {}),
          ...(data.id ? { user_id: data.id } : {}),
          ...(data.plan ? { plan: data.plan } : {}),
          ...(data.pledgeFlow
            ? {
                pledge_flow: String(data.pledgeFlow),
                pledge_id: data.pledgeId || "",
                future_pledge_amount: data.pledgeFutureAmount || 0,
                reminder_date: data.reminderDate || "",
              }
            : {}),
        },
      };

      if (primarySubaccount) {
        requestData.subaccounts = [
          {
            id: primarySubaccount,
            transaction_charge_type: "flat",
            transaction_charge: split.providerSplitCharge,
          },
        ];
      }

      if (data.plan) {
        requestData.payment_plan = data.plan;
      }

      await savePaymentIntent(
        requestData.tx_ref as string,
        requestData.meta as Record<string, unknown>,
      );
      const response = await this.api.post("/payments", requestData);

      return {
        authorization_url: response.data.data.link,
        reference: requestData.tx_ref as string,
        access_code: response.data.data.link,
      };
    } catch (error: any) {
      if (error instanceof PaymentIntentError) throw error;
      console.error("Flutterwave initialization error:", {
        message: error.message,
        response: error.response?.data,
        status: error.response?.status,
        data: error.response?.data?.message,
      });

      let errorMessage =
        error.response?.data?.message ||
        "Failed to initialize payment transaction";
      if (
        error.response?.data?.errors &&
        Array.isArray(error.response.data.errors)
      ) {
        const details = error.response.data.errors
          .map((e: any) => e.message)
          .join(", ");
        errorMessage += `: ${details}`;
      }

      throw new Error(errorMessage);
    }
  },

  verifyTransaction: async function (transactionId: string) {
    const cleanId = String(transactionId).trim();
    if (!/^\d+$/.test(cleanId)) {
      throw new Error("Invalid Flutterwave transaction ID");
    }
    const response = await this.api.get(
      `/transactions/${encodeURIComponent(cleanId)}/verify`,
    );
    return response.data?.data?.status === "successful";
  },

  verifyTransactionFull: async function (transactionId: string) {
    const cleanId = String(transactionId).trim();
    if (!/^\d+$/.test(cleanId)) {
      throw new Error("Invalid Flutterwave transaction ID");
    }
    try {
      const response = await this.api.get(
        `/transactions/${encodeURIComponent(cleanId)}/verify`,
      );
      return await withStoredMeta(response.data?.data);
    } catch (error: any) {
      if (error.response?.status === 400 || error.response?.status === 404) {
        return null;
      }
      throw error;
    }
  },

  /**
   * Verify a transaction by its tx_ref (reference).
   * Flutterwave's primary verify endpoint uses the transaction ID,
   * but after redirect we only have tx_ref. This finds the transaction first.
   */
  verifyByReference: async function (txRef: string) {
    const response = await this.api.get(
      `/transactions/verify_by_reference?tx_ref=${encodeURIComponent(txRef)}`,
    );
    return response.data?.data?.status === "successful";
  },

  verifyByReferenceFull: async function (txRef: string) {
    try {
      const response = await this.api.get(
        `/transactions/verify_by_reference?tx_ref=${encodeURIComponent(txRef)}`,
      );
      return await withStoredMeta(response.data?.data);
    } catch (error: any) {
      if (error.response?.status === 400 || error.response?.status === 404) {
        return null;
      }
      throw error;
    }
  },

  createSubaccount: async function (data: ICreateSubaccount) {
    const bankCode =
      PAYSTACK_TO_FLUTTERWAVE_BANK_CODES[data.bank_code] || data.bank_code;
    const mobile =
      data.business_mobile?.trim() ||
      process.env.REFREEG_SUPPORT_PHONE?.trim() ||
      "08000000000";
    // Flutterwave v3 requires split_type, split_value, and business_mobile;
    // per-payment flat transaction_charge overrides split_value during checkout.
    const payload: Record<string, unknown> = {
      account_bank: bankCode,
      account_number: data.account_number,
      business_name: data.business_name,
      business_email: data.business_email || "no-reply@refreeg.com",
      business_mobile: mobile,
      business_contact_mobile: mobile,
      country: "NG",
      split_type: "percentage",
      split_value: 0.02,
    };

    try {
      const response = await this.api.post("/subaccounts", payload);
      const subaccountId = extractSubaccountId(
        response.data?.data as FlutterwaveSubaccountApiRecord | undefined,
      );
      if (!subaccountId) {
        throw new Error("Flutterwave response missing subaccount_id");
      }
      return {
        subaccount_id: subaccountId,
        account_number: data.account_number,
      };
    } catch (error: unknown) {
      const err = error as FlutterwaveApiErrorShape;
      const body = err.response?.data;
      const message = String(body?.message || err.message || "");

      if (/already exists/i.test(message)) {
        const existingId = await this.findSubaccountByAccountNumber(
          data.account_number,
          bankCode,
        );
        if (existingId) {
          return {
            subaccount_id: existingId,
            account_number: data.account_number,
          };
        }

        console.warn(
          "Flutterwave subaccount already exists but could not be recovered:",
          body ?? message,
        );
      } else {
        console.error(
          "Flutterwave createSubaccount failed:",
          body ?? err.message,
        );
      }

      throw error;
    }
  },

  listBanks: async function () {
    try {
      const response = await this.api.get("/banks/NG");

      return (response.data.data || []).map((bank: any) => ({
        name: bank.name,
        code: bank.code,
      })) as { name: string; code: string }[];
    } catch (error) {
      console.error("Error fetching banks from Flutterwave:", error);
      return [];
    }
  },

  getBankCode: async function (bankName: string) {
    const banks = await this.listBanks();
    const nameLower = bankName.toLowerCase();

    const exact = banks.find((b: any) => b.name.toLowerCase() === nameLower);
    if (exact) return exact.code;

    if (nameLower.includes("opay") || nameLower.includes("paycom")) {
      return (
        banks.find((b: any) => b.name.toLowerCase() === "opay")?.code ||
        "100004"
      );
    }
    if (nameLower.includes("moniepoint")) {
      return (
        banks.find((b: any) => b.name.toLowerCase().includes("moniepoint"))
          ?.code || "50515"
      );
    }
    if (nameLower.includes("kuda")) {
      return (
        banks.find((b: any) => b.name.toLowerCase().includes("kuda"))?.code ||
        "50211"
      );
    }
    if (nameLower.includes("palmpay")) {
      return (
        banks.find((b: any) => b.name.toLowerCase().includes("palmpay"))
          ?.code || "100033"
      );
    }
    if (nameLower.includes("first bank") || nameLower.includes("firstbank")) {
      return (
        banks.find((b: any) => b.name.toLowerCase().includes("first bank"))
          ?.code || "011"
      );
    }
    if (nameLower.includes("ecobank")) {
      return (
        banks.find((b: any) => b.name.toLowerCase().includes("ecobank"))
          ?.code || "050"
      );
    }
    if (nameLower.includes("union bank")) {
      return (
        banks.find((b: any) => b.name.toLowerCase().includes("union bank"))
          ?.code || "032"
      );
    }
    if (nameLower.includes("pocket") || nameLower.includes("teamapt")) {
      return (
        banks.find(
          (b: any) =>
            b.name.toLowerCase().includes("pocket") ||
            b.name.toLowerCase().includes("teamapt"),
        )?.code || "100005"
      );
    }
    if (nameLower.includes("sterling")) {
      return (
        banks.find((b: any) => b.name.toLowerCase().includes("sterling"))
          ?.code || "232"
      );
    }
    if (nameLower.includes("wema")) {
      return (
        banks.find((b: any) => b.name.toLowerCase().includes("wema"))?.code ||
        "035"
      );
    }
    if (nameLower.includes("zenith")) {
      return (
        banks.find((b: any) => b.name.toLowerCase().includes("zenith"))?.code ||
        "057"
      );
    }
    if (nameLower.includes("gtb") || nameLower.includes("guaranty")) {
      return (
        banks.find(
          (b: any) =>
            b.name.toLowerCase().includes("gtb") ||
            b.name.toLowerCase().includes("guaranty"),
        )?.code || "058"
      );
    }
    if (nameLower.includes("uba") || nameLower.includes("united bank")) {
      return (
        banks.find(
          (b: any) =>
            b.name.toLowerCase().includes("uba") ||
            b.name.toLowerCase().includes("united bank"),
        )?.code || "033"
      );
    }
    if (nameLower.includes("access")) {
      return (
        banks.find((b: any) => b.name.toLowerCase().includes("access"))?.code ||
        "044"
      );
    }
    if (nameLower.includes("fcmb")) {
      return (
        banks.find((b: any) => b.name.toLowerCase().includes("fcmb"))?.code ||
        "214"
      );
    }
    if (nameLower.includes("polaris")) {
      return (
        banks.find((b: any) => b.name.toLowerCase().includes("polaris"))
          ?.code || "076"
      );
    }
    if (nameLower.includes("fidelity")) {
      return (
        banks.find((b: any) => b.name.toLowerCase().includes("fidelity"))
          ?.code || "070"
      );
    }
    if (nameLower.includes("jaiz")) {
      return (
        banks.find((b: any) => b.name.toLowerCase().includes("jaiz"))?.code ||
        "301"
      );
    }
    if (nameLower.includes("keystone")) {
      return (
        banks.find((b: any) => b.name.toLowerCase().includes("keystone"))
          ?.code || "082"
      );
    }
    if (nameLower.includes("providus")) {
      return (
        banks.find((b: any) => b.name.toLowerCase().includes("providus"))
          ?.code || "101"
      );
    }
    if (nameLower.includes("stanbic")) {
      return (
        banks.find((b: any) => b.name.toLowerCase().includes("stanbic"))
          ?.code || "221"
      );
    }
    if (nameLower.includes("standard chartered")) {
      return (
        banks.find((b: any) =>
          b.name.toLowerCase().includes("standard chartered"),
        )?.code || "068"
      );
    }
    if (nameLower.includes("vfd")) {
      return (
        banks.find((b: any) => b.name.toLowerCase().includes("vfd"))?.code ||
        "566"
      );
    }
    if (
      nameLower.includes("9mobile") ||
      nameLower.includes("9 mobile") ||
      nameLower.includes("9psb")
    ) {
      return (
        banks.find(
          (b: any) =>
            b.name.toLowerCase().includes("9mobile") ||
            b.name.toLowerCase().includes("9psb"),
        )?.code || "120001"
      );
    }
    if (nameLower.includes("carbon") || nameLower.includes("one finance")) {
      return (
        banks.find((b: any) => b.name.toLowerCase().includes("carbon"))?.code ||
        "565"
      );
    }
    if (nameLower.includes("paga")) {
      return (
        banks.find((b: any) => b.name.toLowerCase().includes("paga"))?.code ||
        "100002"
      );
    }
    if (nameLower.includes("rubies")) {
      return (
        banks.find((b: any) => b.name.toLowerCase().includes("rubies"))?.code ||
        "125"
      );
    }

    const partial = banks.find(
      (b: any) =>
        b.name.toLowerCase().includes(nameLower) ||
        nameLower.includes(b.name.toLowerCase()),
    );

    return partial?.code || null;
  },

  /**
   * Find an existing Flutterwave subaccount by account number.
   * Used as a recovery path when "already exists" is returned during creation.
   * Paginates through all pages to ensure the subaccount is found.
   */
  findSubaccountByAccountNumber: async function (
    accountNumber: string,
    bankCode?: string,
  ): Promise<string | null> {
    try {
      let page = 1;
      const limit = 100;
      const maxPages = 50;
      const normalizedBank = bankCode?.trim();

      while (page <= maxPages) {
        const response = await this.api.get(
          `/subaccounts?limit=${limit}&page=${page}`,
        );
        const subaccounts: FlutterwaveSubaccountApiRecord[] =
          response.data?.data || [];

        if (subaccounts.length === 0) break;

        const wanted = normalizeAccountNumber(accountNumber);
        const match = wanted
          ? subaccounts.find((s) => {
              const stored = normalizeAccountNumber(s.account_number);
              if (!stored || stored !== wanted) return false;
              // Prevent phone-derived account collisions (e.g. OPay vs PalmPay).
              return (
                !normalizedBank ||
                !s.account_bank ||
                String(s.account_bank).trim() === normalizedBank
              );
            })
          : undefined;

        if (match) {
          const recoveredId = extractSubaccountId(match);
          if (recoveredId) return recoveredId;
        }

        const totalPages = Number(response.data?.meta?.page_info?.total_pages);
        if (Number.isFinite(totalPages) && totalPages > 0) {
          if (page >= totalPages) break;
        } else if (subaccounts.length < limit) {
          break;
        }

        page++;
      }

      return null;
    } catch (error: unknown) {
      const err = error as FlutterwaveApiErrorShape;
      console.error(
        "Flutterwave subaccount lookup failed:",
        err.response?.data ?? err.message ?? error,
      );
      return null;
    }
  },

  verifyAccountNumber: async function (
    accountNumber: string,
    bankCode: string,
  ) {
    try {
      const response = await this.api.post("/accounts/resolve", {
        account_number: accountNumber,
        account_bank: bankCode,
      });

      return {
        account_name: response.data.data.account_name,
        bank_id: 0,
      };
    } catch (error: any) {
      console.error(
        "Error verifying account on Flutterwave:",
        error.response?.data || error.message || error,
      );

      throw new Error(
        error.response?.data?.message || "Failed to verify account number",
      );
    }
  },

  /**
   * Charge a saved card (token): used for scheduled pledge fulfillment.
   * @see https://developer.flutterwave.com/docs/recurring-payments/tokenized-charges
   */
  chargeToken: async function (params: {
    token: string;
    email: string;
    amountNgn: number;
    serviceFeeNgn: number;
    reference: string;
    causeId: string;
    subaccount?: string;
    metadata: Record<string, string | number | boolean | undefined>;
  }) {
    const totalAmount = params.amountNgn + params.serviceFeeNgn;

    const body: Record<string, unknown> = {
      token: params.token,
      email: params.email,
      amount: totalAmount,
      tx_ref: params.reference,
      currency: "NGN",
      meta: params.metadata,
    };

    if (params.subaccount?.trim()) {
      body.subaccounts = [
        {
          id: params.subaccount,
          transaction_charge_type: "flat",
          transaction_charge: params.serviceFeeNgn,
        },
      ];
    }

    await savePaymentIntent(params.reference, params.metadata);
    const response = await this.api.post("/tokenized-charges", body);
    return {
      status: response.data.data.status,
      reference: response.data.data.tx_ref,
      gateway_response: response.data.data.processor_response,
    };
  },
};

export default Flutterwave;
