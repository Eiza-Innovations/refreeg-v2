import type { Option } from "@/types/options";

export const userStatusFilterOptions = [
  { label: "Any status", value: "all" },
  { label: "Active", value: "active" },
  { label: "Blocked", value: "blocked" },
] as const satisfies readonly Option[];

export const userRoleFilterOptions = [
  { label: "Any role", value: "all" },
  { label: "Admin", value: "admin" },
  { label: "Manager", value: "manager" },
  { label: "User", value: "user" },
] as const satisfies readonly Option[];

export const userJoinedFilterOptions = [
  { label: "Any time", value: "all" },
  { label: "Last 7 days", value: "7d" },
  { label: "Last 30 days", value: "30d" },
  { label: "Last 90 days", value: "90d" },
  { label: "Last 12 months", value: "365d" },
] as const satisfies readonly Option[];

export const userKycFilterOptions = [
  { label: "Any KYC", value: "all" },
  { label: "Approved", value: "approved" },
  { label: "Pending", value: "pending" },
  { label: "Rejected", value: "rejected" },
  { label: "Not submitted", value: "none" },
] as const satisfies readonly Option[];
