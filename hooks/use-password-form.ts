"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getHasPasswordAction,
  updatePasswordAction,
} from "@/actions/users/auth-actions";
import { toast } from "@/hooks/use-toast";
import { useValidator } from "@/hooks/use-validator";
import {
  changePasswordSchema,
  type ChangePasswordFields,
} from "@/lib/schemas/registration.schema";

const hasPasswordKey = ["has-password"];

/** Card text for changing an existing password or setting a first one. */
const passwordCopy = {
  change: {
    description: "Change the password used to sign in with your email.",
    newPasswordLabel: "New password",
    submitLabel: "Update password",
    savedTitle: "Password updated",
    savedDescription: "Your password has been changed.",
  },
  set: {
    description:
      "Your account was created with Google. Set a password to also sign in with your email.",
    newPasswordLabel: "Password",
    submitLabel: "Set password",
    savedTitle: "Password set",
    savedDescription:
      "You can now sign in with your email and this password too.",
  },
} as const;
const emptyForm: ChangePasswordFields = {
  currentPassword: "",
  newPassword: "",
  confirmPassword: "",
};

/** Form state, validation and the save call for the settings password card. */
export function usePasswordForm() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(emptyForm);
  const { errors, validate, clearError, setError } = useValidator({
    store: form,
    schema: changePasswordSchema,
  });

  const hasPasswordQuery = useQuery({
    queryKey: hasPasswordKey,
    queryFn: () => getHasPasswordAction(),
  });
  const hasPassword = hasPasswordQuery.data;
  const copy = hasPassword ? passwordCopy.change : passwordCopy.set;

  const save = useMutation({
    mutationFn: () =>
      updatePasswordAction(
        hasPassword ? form.currentPassword : null,
        form.newPassword,
      ),
    onSuccess: (result) => {
      if (!result.success) return;
      toast({ title: copy.savedTitle, description: copy.savedDescription });
      queryClient.setQueryData(hasPasswordKey, true);
      setForm(emptyForm);
    },
  });

  const submitError = save.data?.error ?? save.error?.message;

  const setFormFields = <K extends keyof ChangePasswordFields>(
    key: K,
    value: ChangePasswordFields[K],
  ) => {
    if (submitError) save.reset();
    setForm((current) => ({ ...current, [key]: value }));
    clearError(key);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const valid = validate();
    const missingCurrent = hasPassword && !form.currentPassword;
    if (missingCurrent)
      setError("currentPassword", "Enter your current password");
    if (!valid || missingCurrent || save.isPending) return;
    save.mutate();
  };

  return {
    hasPassword,
    copy,
    isLoading: hasPasswordQuery.isPending,
    loadError: hasPasswordQuery.error?.message,
    form,
    setFormFields,
    errors,
    submitError,
    isSaving: save.isPending,
    handleSubmit,
  };
}
