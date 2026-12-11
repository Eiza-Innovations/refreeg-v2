"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { requestEmailChangeAction } from "@/actions/users/auth-actions";
import { toast } from "@/hooks/use-toast";
import { useValidator } from "@/hooks/use-validator";
import { signinSchema, type SigninFields } from "@/lib/schemas/signin.schema";

const emptyForm: SigninFields = { email: "", password: "" };

/** Dialog text once a change has failed after asking for the password. */
const failedCopy = {
  bannerVariant: "neutral",
  bannerTitle: "Your email has not changed",
  bannerDescription:
    "Nothing was sent. An email change can move the whole account, which is why it asks for your password.",
  submitLabel: "Try again",
  canCancel: true,
} as const;

/** Form state, validation and the request call for the change-email dialog. */
export function useChangeEmailForm(currentEmail: string, onSent: () => void) {
  const [form, setForm] = useState(emptyForm);
  const { errors, setErrors, validate, clearError } = useValidator({
    store: form,
    schema: signinSchema,
  });

  const send = useMutation({
    mutationFn: (fields: SigninFields) =>
      requestEmailChangeAction(fields.email, fields.password),
    onSuccess: (result, fields) => {
      if (!result.success) return;
      toast({
        title: "Confirmation sent",
        description: `Check ${fields.email.trim()} and click the link to finish changing your email.`,
      });
      onSent();
    },
  });

  const failure = send.data?.success === false ? send.data : null;
  const badPassword = failure?.code === "bad_password";
  // An error stays until the field it is about is edited; the note under the
  // fields keeps saying the change did not go through.
  const sent = send.variables;
  const passwordEdited = sent?.password !== form.password;
  const emailEdited = sent?.email !== form.email;
  const failed = badPassword || failure?.code === "no_password";
  const copy = failed
    ? failedCopy
    : ({
        bannerVariant: "gold",
        bannerTitle: "We will email the new address to confirm it",
        bannerDescription: `Receipts and alerts keep going to ${currentEmail} until you click that link.`,
        submitLabel: "Send the confirmation",
        canCancel: false,
      } as const);

  const setFormFields = <K extends keyof SigninFields>(
    key: K,
    value: SigninFields[K],
  ) => {
    setForm((current) => ({ ...current, [key]: value }));
    clearError(key);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!validate() || send.isPending) return;
    send.mutate(form);
  };

  const reset = () => {
    setForm(emptyForm);
    setErrors({});
    send.reset();
  };

  return {
    form,
    setFormFields,
    errors,
    passwordError: badPassword && !passwordEdited ? failure.error : undefined,
    submitError:
      badPassword || emailEdited
        ? undefined
        : (failure?.error ?? send.error?.message),
    copy,
    isSending: send.isPending,
    handleSubmit,
    reset,
  };
}
