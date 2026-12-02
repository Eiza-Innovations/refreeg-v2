import { defaultAudienceSpec } from "@/lib/email/audience-spec";
import { newBlock } from "@/lib/email/block-field";
import type { EmailBlock } from "@/types/email-types";

/** What the compose form shows before anything is typed. */
export const emptyAnnouncementForm = () => ({
  audience: defaultAudienceSpec(),
  title: "",
  // Fixed ids: this runs on the server too, and random ones would not match
  // the browser's, breaking hydration of each field's label and id.
  blocks: [
    newBlock("heading", "start-heading"),
    { ...newBlock("paragraph", "start-greeting"), text: "Hi {first_name}," },
  ] as EmailBlock[],
  sendLater: false,
  sendAt: "",
});
