import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "@/hooks/use-toast";

const notices: Record<
  string,
  { title: string; description: string; variant?: "destructive" }
> = {
  org_viewer: {
    title: "Viewers cannot create",
    description: "Ask an organisation admin to change your role.",
    variant: "destructive",
  },
  kyc_required: {
    title: "Company Verification Required",
    description:
      "Upload your company documents and director IDs for manual review.",
    variant: "destructive",
  },
  kyc_pending: {
    title: "Verification Under Review",
    description:
      "Your company documents are pending manual review (about 2 working days).",
  },
  kyc_rejected: {
    title: "Verification Rejected",
    description:
      "Review the rejection note below and re-upload your documents.",
    variant: "destructive",
  },
};

/** Says once why a gated page sent the organisation here. */
export function useOrganizationNotice() {
  const errorParam = useSearchParams().get("error");
  const hasShown = useRef(false);

  useEffect(() => {
    const notice = errorParam ? notices[errorParam] : undefined;
    if (!notice || hasShown.current) return;
    hasShown.current = true;
    toast(notice);
  }, [errorParam]);
}
