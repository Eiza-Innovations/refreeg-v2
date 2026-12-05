import { Suspense } from "react";

import Hero from "@/components/home/hero";

import LiveCampaigns from "@/components/home/LiveCampaigns";
import { LiveSpotlight } from "@/components/home/LiveSpotlight";
import { WishlistBand } from "@/components/home/WishlistBand";
import { HomeWishlistCarousel } from "@/components/home/wishlist/HomeWishlistCarousel";
import { HomeWishlistCarouselSkeleton } from "@/components/home/wishlist/HomeWishlistCarouselSkeleton";

import { LiveAnnouncementMarquee } from "@/components/ui/live-announcement-marquee";

import { RoutedOnChain } from "@/components/home/RoutedOnChain";
import { MoneyTrail } from "@/components/home/MoneyTrail";
import { Metadata } from "next";
import Accountability from "@/components/home/Accountability";

export const metadata: Metadata = {
  title: "Refreeg - Powering Giving",
  description:
    "Join Refreeg to launch causes, create a wishlist, start petitions, and drive social change with secure, transparent crowdfunding.",
};

export const revalidate = 300;

export default function Home() {
  return (
    <div className="flex flex-col min-h-screen mt-12 md:mt-16 ">
      <Hero />
      <WishlistBand />
      <Suspense fallback={<HomeWishlistCarouselSkeleton />}>
        <HomeWishlistCarousel />
      </Suspense>
      <LiveSpotlight />
      <LiveCampaigns />

      <div className="mx-8">
        <RoutedOnChain />
      </div>

      <LiveAnnouncementMarquee />

      <MoneyTrail />

      <LiveAnnouncementMarquee />

      <div className="mx-8">
        <Accountability />
      </div>
    </div>
  );
}
