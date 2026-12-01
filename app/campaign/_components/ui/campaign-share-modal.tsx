"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";

export const CampaignShareModal = dynamic(
  () =>
    import("@/components/engagement/ShareModal").then((mod) => mod.ShareModal),
  {
    ssr: false,
    loading: () => <Skeleton className="h-10 w-10 rounded-full" />,
  },
);
