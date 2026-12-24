"use client";

import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FieldError } from "@/components/ui/field-error";
import type { GiftContactFieldsProps } from "@/types/wishlist-types";

export function GiftContactFields({
  form,
  showName,
  showEmail,
  nameError,
  emailError,
  disabled,
  onName,
  onEmail,
}: GiftContactFieldsProps) {
  const id = useId();

  if (!showName && !showEmail) return null;

  return (
    <div className="mt-5 space-y-4">
      {showName && (
        <div className="space-y-2">
          <Label htmlFor={`${id}-name`}>Your name</Label>
          <Input
            id={`${id}-name`}
            autoComplete="name"
            value={form.name}
            maxLength={120}
            required
            disabled={disabled}
            aria-invalid={Boolean(nameError)}
            aria-describedby={nameError ? `${id}-name-error` : undefined}
            onChange={(event) => onName(event.target.value)}
          />
          <div id={`${id}-name-error`}>
            <FieldError message={nameError} />
          </div>
        </div>
      )}
      {showEmail && (
        <div className="space-y-2">
          <Label htmlFor={`${id}-email`}>Email for your receipt</Label>
          <Input
            id={`${id}-email`}
            type="email"
            autoComplete="email"
            value={form.email}
            maxLength={254}
            required
            disabled={disabled}
            aria-invalid={Boolean(emailError)}
            aria-describedby={emailError ? `${id}-email-error` : undefined}
            onChange={(event) => onEmail(event.target.value)}
          />
          <div id={`${id}-email-error`}>
            <FieldError message={emailError} />
          </div>
        </div>
      )}
    </div>
  );
}
