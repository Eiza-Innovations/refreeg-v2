import { AnnouncementMarquee } from "@/components/ui/announcement-marquee";
import { getLiveAnnouncements } from "@/lib/causes/live-announcements";
import type { AnnouncementMarqueeProps } from "@/types/announcement";

export async function LiveAnnouncementMarquee({
  usePlaceholderWhenEmpty = false,
  ...props
}: Omit<AnnouncementMarqueeProps, "liveRecords">) {
  const liveRecords = await getLiveAnnouncements();
  return (
    <AnnouncementMarquee
      {...props}
      liveRecords={liveRecords}
      usePlaceholderWhenEmpty={usePlaceholderWhenEmpty}
    />
  );
}
