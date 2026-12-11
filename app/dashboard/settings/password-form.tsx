"use client";

import type { ReactNode } from "react";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { largeFieldClass } from "@/components/ui/field-styles";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { usePasswordForm } from "@/hooks/use-password-form";
import { SettingsCard } from "./components/settings-card";

export function PasswordForm() {
  const {
    hasPassword,
    copy,
    isLoading,
    loadError,
    form,
    setFormFields,
    errors,
    submitError,
    isSaving,
    handleSubmit,
  } = usePasswordForm();

  const card = (body: ReactNode, description?: string) => (
    <SettingsCard icon={KeyRound} title="Password" description={description}>
      {body}
    </SettingsCard>
  );

  if (loadError) return card(<FieldError message={loadError} />);
  if (isLoading) return card(<Skeleton className="h-64 w-full rounded-xl" />);

  return card(
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {hasPassword && (
        <div className="space-y-2">
          <Label htmlFor="currentPassword">Current password</Label>
          <Input
            id="currentPassword"
            type="password"
            className={largeFieldClass}
            autoComplete="current-password"
            value={form.currentPassword}
            onChange={(e) => setFormFields("currentPassword", e.target.value)}
            aria-invalid={!!errors.currentPassword}
          />
          <FieldError message={errors.currentPassword} />
        </div>
      )}
      <div className="space-y-2">
        <Label htmlFor="newPassword">{copy.newPasswordLabel}</Label>
        <Input
          id="newPassword"
          type="password"
          className={largeFieldClass}
          autoComplete="new-password"
          value={form.newPassword}
          onChange={(e) => setFormFields("newPassword", e.target.value)}
          aria-invalid={!!errors.newPassword}
        />
        <FieldError message={errors.newPassword} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="confirmPassword">Confirm password</Label>
        <Input
          id="confirmPassword"
          type="password"
          className={largeFieldClass}
          autoComplete="new-password"
          value={form.confirmPassword}
          onChange={(e) => setFormFields("confirmPassword", e.target.value)}
          aria-invalid={!!errors.confirmPassword}
        />
        <FieldError message={errors.confirmPassword} />
      </div>
      <FieldError message={submitError} />
      <Button type="submit" variant="ink" disabled={isSaving}>
        {isSaving ? "Saving…" : copy.submitLabel}
      </Button>
    </form>,
    copy.description,
  );
}
