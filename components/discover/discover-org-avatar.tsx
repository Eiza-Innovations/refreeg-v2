import { DISCOVER_AVATAR_TONES } from "@/lib/causes/discover-constants";
import { Span } from "@/components/marketing/Typography";
import { cn, getInitials } from "@/lib/utils";

export function OrgAvatar({ name }: { name: string }) {
  const initials = getInitials(name, "RG");
  const tone =
    DISCOVER_AVATAR_TONES[
      [...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) %
        DISCOVER_AVATAR_TONES.length
    ];
  return (
    <Span
      className={cn(
        "flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full text-[8px] font-bold",
        tone,
      )}
    >
      {initials}
    </Span>
  );
}
