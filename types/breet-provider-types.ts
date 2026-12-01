export interface BreetBank {
  id: string;
  name: string;
}

export interface BreetWallet {
  id: string;
  address: string;
  label: string;
}

export interface BreetDepositAsset {
  id: string;
  identifier: string;
  symbol: string;
  network: string;
}

export type BreetTradeLookup = "found" | "not-found" | "unavailable";

export interface ParsedBreetLabel {
  donorId: string | null;
  causeId: string | null;
}

export type BreetBankValidation =
  | {
      status: "valid";
      accountName: string;
      bankName: string;
    }
  | {
      status: "invalid";
      message: string;
    }
  | {
      status: "unavailable";
    };
