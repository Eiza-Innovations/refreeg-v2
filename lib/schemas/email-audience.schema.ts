import { z } from "zod";
import { emailAudienceValues } from "@/lib/options/email-audience.options";

export const LOCATION_MAX = 80;
const MAX_EXCLUDED_EMAILS = 500;
export const MAX_INCLUDED_EMAILS = 500;
/** How many addresses that will not receive an email are listed back to the admin. */
export const UNMATCHED_SHOWN = 50;
export const SEGMENT_NAME_MAX = 60;

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date")
  .refine((value) => !Number.isNaN(Date.parse(value)), "Use a valid date");

const audience = z.enum(emailAudienceValues, {
  errorMap: () => ({ message: "Choose who gets this" }),
});

const emailList = (max: number, tooMany: string) =>
  z
    .array(z.string().trim().toLowerCase().email("Enter valid email addresses"))
    .max(max, tooMany);

const filtersSchema = z
  .object({
    location: z.string().trim().min(1).max(LOCATION_MAX).optional(),
    joinedFrom: day.optional(),
    joinedTo: day.optional(),
    lastDonatedWithinDays: z.number().int().min(1).max(3650).optional(),
    minTotalDonated: z.number().min(0).max(1_000_000_000).optional(),
    minDonationCount: z.number().int().min(0).max(100_000).optional(),
    hasActiveCampaign: z.boolean().optional(),
    startedPetition: z.boolean().optional(),
    signedPetition: z.boolean().optional(),
    hasWishlist: z.boolean().optional(),
    gaveToWishlist: z.boolean().optional(),
    kyc: z.enum(["approved", "pending", "rejected", "none"]).optional(),
  })
  .superRefine(({ joinedFrom, joinedTo }, ctx) => {
    if (joinedFrom && joinedTo && joinedFrom > joinedTo) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["joinedTo"],
        message: "End date must be on or after the start date",
      });
    }
  });

/** Base group, narrowing filters, and who to leave out. */
export const audienceSpecSchema = z
  .object({
    base: audience,
    filters: filtersSchema,
    excludeGroups: z.array(audience).max(emailAudienceValues.length),
    excludeEmails: emailList(
      MAX_EXCLUDED_EMAILS,
      `Leave out at most ${MAX_EXCLUDED_EMAILS} addresses`,
    ),
    // Defaults to none so audiences saved before this existed still parse.
    includeEmails: emailList(
      MAX_INCLUDED_EMAILS,
      `Send to at most ${MAX_INCLUDED_EMAILS} addresses`,
    ).default([]),
  })
  .superRefine(({ base, excludeGroups, includeEmails }, ctx) => {
    if (base === "specific_people" && includeEmails.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["includeEmails"],
        message: "Add at least one email address",
      });
    }
    if (excludeGroups.includes("specific_people")) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["excludeGroups"],
        message: "Use the list of addresses to leave specific people out",
      });
    }
    if (excludeGroups.includes("all_users")) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["excludeGroups"],
        message: "Leaving out all users would leave nobody",
      });
    }
    if (excludeGroups.includes(base)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["excludeGroups"],
        message: "You cannot leave out the group you started with",
      });
    }
  });

export const savedAudienceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Give this audience a name")
    .max(
      SEGMENT_NAME_MAX,
      `Keep the name under ${SEGMENT_NAME_MAX} characters`,
    ),
  spec: audienceSpecSchema,
});

export type SavedAudienceInput = z.input<typeof savedAudienceSchema>;
