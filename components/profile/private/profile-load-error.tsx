import { EmptyState } from "@/components/ui/empty-state";
import { ProfilePageFrame } from "./profile-page-frame";
export function ProfileLoadError({ error }: { error: string }) {
  return (
    <ProfilePageFrame>
      <EmptyState title="Couldn't load your profile" description={error} />
    </ProfilePageFrame>
  );
}
