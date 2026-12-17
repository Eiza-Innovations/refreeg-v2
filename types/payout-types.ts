import type { BankProfile } from "@/app/dashboard/settings/bank-account.shared";

export interface PayoutCountryOption {
  value: string;
  label: string;
  needsBranch: boolean;
}

export interface ForeignPayoutInput {
  userId: string;
  country: string;
  accountNumber: string;
  accountName: string;
  bankCode: string;
  branchCode?: string;
  email?: string;
  mobile?: string;
}

export interface UseBankProps {
  initialData?: BankProfile;
  userId: string;
  businessEmail: string;
}

export interface BankAccountFieldsProps {
  mode: "create" | "edit";
  profile: BankProfile;
  userId: string;
  businessEmail: string;
  onSaved: (account: BankProfile) => void;
}

export interface BankComboboxProps {
  label: string;
  placeholder: string;
  options: { name: string; code: string }[];
  value: string;
  disabled?: boolean;
  onSelect: (name: string) => void;
}
