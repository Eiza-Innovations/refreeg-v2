import type { Metadata } from "next";
import type { ReactNode } from "react";

const adminTitle = "RefreeG Admin";

export const metadata: Metadata = {
  title: {
    absolute: adminTitle,
    template: `%s - ${adminTitle}`,
  },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return children;
}
