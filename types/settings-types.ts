import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import type { Option } from "@/types/options";

export type SettingsNavOption = Option & {
  description: string;
  icon: LucideIcon;
  orgOnly?: boolean;
  verification?: boolean;
};

export type SettingsNavProps = {
  isOrganization?: boolean;
  isVerified?: boolean;
};

export type SettingsShellProps = {
  children?: ReactNode;
  isOrganization?: boolean;
  isVerified?: boolean;
  hideNav?: boolean;
  /** Shown above the nav and content. */
  header?: ReactNode;
  /** Replaces `children` on phones, which then show only on wide screens. */
  phoneContent?: ReactNode;
};

export type SettingsHeaderProps = {
  message?: string;
  error?: boolean;
};

export type SettingsItemProps = {
  title: string;
  description: string;
  href: string;
  icon?: ReactNode;
  destructive?: boolean;
};

/** The signed-in account's email, for the Security section and its cards. */
export type AccountEmailProps = {
  email: string | null;
};

export type DeleteAccountDialogProps = AccountEmailProps & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export type ChangeEmailModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentEmail: string;
};

/** A Security-page card; the header shows only when `title` is set. */
export type SettingsCardProps = {
  children: ReactNode;
  title?: string;
  description?: string;
  icon?: LucideIcon;
  destructive?: boolean;
};
