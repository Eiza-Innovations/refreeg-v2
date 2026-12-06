"use client";

import { MyItemMenu } from "@/components/dashboard/MyItemMenu";
import { deleteCause } from "@/actions/causes/cause-moderation-actions";
import type { CauseDropdownProps } from "@/types/cause-types";

export function CauseDropdown({ causeId, causeSlug }: CauseDropdownProps) {
  return (
    <MyItemMenu
      noun="campaign"
      viewHref={`/causes/${causeSlug || causeId}`}
      editHref={`/dashboard/causes/${causeId}/edit`}
      onDelete={() => deleteCause(causeId)}
    />
  );
}
