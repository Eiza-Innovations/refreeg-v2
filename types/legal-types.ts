import type { ReactNode } from "react";

export interface LegalPageProps {
  title: string;
  updated: string;
  sections: readonly {
    id: string;
    title: string;
    body: readonly ReactNode[];
    points?: readonly string[];
  }[];
  children: ReactNode;
}
