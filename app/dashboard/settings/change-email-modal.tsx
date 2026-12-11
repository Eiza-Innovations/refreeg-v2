"use client";

import { Icons } from "@/components/layout/Icons";
import { Button } from "@/components/ui/button";
import { CalloutBanner } from "@/components/ui/callout-banner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/field-error";
import {
  dialogContentClass,
  largeFieldClass,
} from "@/components/ui/field-styles";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useChangeEmailForm } from "@/hooks/use-change-email-form";
import { cn } from "@/lib/utils";
import type { ChangeEmailModalProps } from "@/types/settings-types";

export function ChangeEmailModal({
  open,
  onOpenChange,
  currentEmail,
}: ChangeEmailModalProps) {
  const {
    form,
    setFormFields,
    errors,
    passwordError,
    submitError,
    copy,
    isSending,
    handleSubmit,
    reset,
  } = useChangeEmailForm(currentEmail, () => handleClose(false));

  function handleClose(next: boolean) {
    if (!next) reset();
    onOpenChange(next);
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent
        overlayClassName="bg-ink/40 backdrop-blur-[1px]"
        className={cn(dialogContentClass, "gap-0 p-0 sm:max-w-[420px]")}
      >
        <form
          onSubmit={handleSubmit}
          noValidate
          className="px-6 pb-6 pt-7 sm:px-7 sm:pb-7 sm:pt-8"
        >
          <DialogHeader className="space-y-0 text-left">
            <DialogTitle className="font-fraunces text-2xl font-semibold leading-tight text-ink">
              Change your email
            </DialogTitle>
            <DialogDescription className="sr-only">
              Enter a replacement address and confirm with your password. A
              verification link will be sent.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-7 space-y-5">
            <div className="space-y-2">
              <Label htmlFor="newEmail">New email</Label>
              <Input
                id="newEmail"
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={(e) => setFormFields("email", e.target.value)}
                placeholder="you@work.ng"
                aria-invalid={!!errors.email}
                className={largeFieldClass}
              />
              <FieldError message={errors.email} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="emailChangePassword">Your password</Label>
              <Input
                id="emailChangePassword"
                type="password"
                autoComplete="current-password"
                value={form.password}
                onChange={(e) => setFormFields("password", e.target.value)}
                aria-invalid={!!(errors.password ?? passwordError)}
                className={largeFieldClass}
              />
              <FieldError message={errors.password ?? passwordError} />
            </div>

            <CalloutBanner
              variant={copy.bannerVariant}
              title={copy.bannerTitle}
              description={copy.bannerDescription}
            />

            <FieldError message={submitError} />

            <Button
              type="submit"
              variant="ink"
              className="mt-1 h-11 w-full"
              disabled={isSending}
            >
              {isSending ? (
                <>
                  <Icons.spinner className="mr-2 h-4 w-4 animate-spin" />
                  Sending…
                </>
              ) : (
                copy.submitLabel
              )}
            </Button>

            {copy.canCancel ? (
              <Button
                type="button"
                variant="bare"
                size="bare"
                onClick={() => handleClose(false)}
                className="w-full text-sm font-medium text-ink/70 hover:text-ink"
              >
                Cancel the change
              </Button>
            ) : null}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
