import type { Option } from "@/types/options";

export interface BankProfile {
  account_number: string | null;
  bank_name: string | null;
  account_name: string | null;
  sub_account_code: string | null;
  payout_country?: string | null;
}

export interface BankBranch {
  name: string;
  code: string;
}

export interface PayoutBank extends BankBranch {
  id?: number;
}

export interface PayoutCountryOption extends Option {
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
  options: readonly BankBranch[];
  value: string;
  disabled?: boolean;
  onSelect: (name: string) => void;
}

export interface AccountNameFieldProps {
  value: string;
  isAbroad: boolean;
  isVerifying: boolean;
  verificationError?: string;
  error?: string;
  onChange: (value: string) => void;
}
