"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { useCampaignView } from "@/hooks/use-campaign-view";
import { stagger } from "@/lib/causes/campaign-constants";
import { causePublicPath } from "@/lib/causes/slug";
import { goalPercent } from "@/lib/progress";
import type {
  CampaignQualityLabProps,
  TabKey,
} from "@/types/campaign-view-types";
import { useCampaignDonation } from "./hooks/use-campaign-donation";
import { CampaignHealthCard } from "./ui/campaign-health-card";
import { CampaignMedia } from "./ui/campaign-media";
import { CampaignStory } from "./ui/campaign-story";
import { CampaignUpdates } from "./ui/campaign-updates";
import { DonateCard } from "./ui/donate-card";
import { HeroSummary } from "./ui/hero-summary";
import { MobileDonateBar } from "./ui/mobile-donate-bar";
import { ProgressCard } from "./ui/progress-card";
import { TabsCard } from "./ui/tabs-card";
import { TrustPanel } from "./ui/trust-panel";

export default function CampaignQualityLab({
  cause,
  donors,
  comments,
  profile,
  currentUserId,
  proofUpdates = [],
  ownerPendingMilestones,
}: CampaignQualityLabProps) {
  const donationState = useCampaignDonation(0);
  const { baseUrl, shareUrl, donateRef, isDonateVisible, scrollToDonate } =
    useCampaignView(cause);
  const [activeTab, setActiveTab] = useState<TabKey>("Comments");

  const formattedDate = new Date(cause.created_at).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="min-h-screen overflow-x-hidden bg-cream text-ink">
      <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-4 px-4 pb-24 pt-4 sm:gap-6 sm:px-6 sm:pb-28 sm:pt-6 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(340px,1fr)] lg:items-start lg:gap-8 lg:px-8">
        <motion.div
          className="order-1 lg:col-start-1 lg:row-start-1"
          variants={stagger}
          initial="hidden"
          animate="show"
        >
          <HeroSummary cause={cause} donorsCount={donors.length} />
        </motion.div>
        <aside className="contents lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:block lg:self-start">
          <div className="contents lg:sticky lg:top-24 lg:block">
            <div className="order-4" ref={donateRef}>
              <DonateCard cause={cause} profile={profile} {...donationState} />
            </div>

            <div className="order-5 lg:mt-6">
              <CampaignHealthCard
                donors={donors}
                causeId={cause.id}
                causePath={causePublicPath(cause)}
                currentUserId={currentUserId}
                isFollowing={cause.isFollowing}
              />
            </div>
          </div>
        </aside>

        <div className="order-2 lg:col-start-1 lg:row-start-2">
          <section className="space-y-4 sm:space-y-6">
            <CampaignMedia cause={cause} />
            <ProgressCard
              cause={cause}
              percentRaised={goalPercent(cause.raised, cause.goal)}
              shareUrl={shareUrl}
            />
          </section>
        </div>

        <div className="order-3 lg:col-start-1 lg:row-start-3">
          <section className="space-y-4 sm:space-y-6">
            <CampaignStory cause={cause} formattedDate={formattedDate} />
          </section>
        </div>

        <div className="order-5 space-y-4 sm:space-y-6 lg:col-start-1 lg:row-start-4">
          <section className="space-y-4 sm:space-y-6">
            <TrustPanel baseUrl={baseUrl} cause={cause} />
            <CampaignUpdates
              cause={cause}
              updates={proofUpdates}
              ownerPendingMilestones={ownerPendingMilestones}
            />
          </section>

          <section>
            <TabsCard
              cause={cause}
              formattedDate={formattedDate}
              comments={comments}
              currentUserId={currentUserId}
              activeTab={activeTab}
              setActiveTab={setActiveTab}
            />
          </section>
        </div>
      </main>

      {!isDonateVisible && (
        <MobileDonateBar raised={cause.raised} onDonate={scrollToDonate} />
      )}
    </div>
  );
}
