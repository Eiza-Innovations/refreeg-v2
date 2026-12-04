"use client";

import { useEffect, useRef, useState } from "react";
import { causePublicPath } from "@/lib/causes/slug";
import { getBaseURL } from "@/lib/utils";
import type { CauseDetail } from "@/types/campaign-view-types";

/** Share link and donate-card visibility for the campaign page. */
export function useCampaignView(cause: CauseDetail) {
  const donateRef = useRef<HTMLDivElement | null>(null);
  const [isDonateVisible, setIsDonateVisible] = useState(false);
  const baseUrl = getBaseURL();
  const [shareUrl, setShareUrl] = useState(
    `${baseUrl}${causePublicPath(cause)}`,
  );

  useEffect(() => setShareUrl(window.location.href), []);

  useEffect(() => {
    const donationElement = donateRef.current;
    if (!donationElement || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      ([entry]) => setIsDonateVisible(entry.isIntersecting),
      { threshold: 0.1 },
    );

    observer.observe(donationElement);
    return () => observer.disconnect();
  }, []);

  const scrollToDonate = () =>
    donateRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  return { baseUrl, shareUrl, donateRef, isDonateVisible, scrollToDonate };
}
