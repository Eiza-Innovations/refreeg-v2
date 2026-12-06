import { profileGenderOptions } from "@/lib/options/profile.options";
import { z } from "zod";
import { usernameSchema } from "@/lib/schemas/onboarding-profile.schema";

export const MAX_BIO_LENGTH = 500;

export const MAX_FULL_NAME_LENGTH = 120;

export const MAX_DISPLAY_NAME_LENGTH = 100;

const nigerianPhonePattern = /^(?:070|080|081|090|091|071)\d{8}$/;

export const profileUpdateSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(1, "Full name is required")
    .max(
      MAX_FULL_NAME_LENGTH,
      `Full name must be ${MAX_FULL_NAME_LENGTH} characters or fewer`,
    ),
  display_name: z.string().trim().max(MAX_DISPLAY_NAME_LENGTH),
  username: z.union([usernameSchema, z.literal("")]),
  phone: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || nigerianPhonePattern.test(value),
      "Enter a valid Nigerian phone number (e.g. 08012345678)",
    ),
  location: z.string().trim(),
  gender: z
    .string()
    .refine(
      (value) => profileGenderOptions.some((option) => option.value === value),
      "Invalid gender value",
    ),
  bio: z
    .string()
    .max(MAX_BIO_LENGTH, `Bio must be ${MAX_BIO_LENGTH} characters or fewer`),
});

export type ProfileUpdateFields = z.infer<typeof profileUpdateSchema>;
