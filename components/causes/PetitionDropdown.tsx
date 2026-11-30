"use client";

import { MyItemMenu } from "@/components/dashboard/MyItemMenu";
import { deletePetition } from "@/actions/petitions/petition-actions";
import type { PetitionDropdownProps } from "@/types/petition-types";

export function PetitionDropdown({ petitionId }: PetitionDropdownProps) {
  return (
    <MyItemMenu
      noun="petition"
      viewHref={`/petitions/${petitionId}`}
      editHref={`/dashboard/petitions/${petitionId}/edit`}
      onDelete={() => deletePetition(petitionId)}
    />
  );
}
