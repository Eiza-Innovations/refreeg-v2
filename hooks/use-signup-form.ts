"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "nextjs-toploader/app";
import { useAuth } from "@/hooks/use-auth";
import { useSocialSignIn } from "@/hooks/use-social-sign-in";
import { useValidator } from "@/hooks/use-validator";
import { toast } from "@/hooks/use-toast";
import { safeRedirect } from "@/lib/auth/safe-redirect";
import { withQuery } from "@/lib/auth/with-query";
import { normalizeRegistrationInput } from "@/lib/auth/registration";
import type { SignupAccountType } from "@/lib/auth/registration";
import {
  signupSchema,
  type SignupFields,
} from "@/lib/schemas/registration.schema";
import type { SignupCopy, SignupTracking } from "@/types/auth-types";

export function useSignupForm(copy: SignupCopy) {
  const router = useRouter();
  const { user } = useAuth();

  const [form, setForm] = useState({
    email: "",
    password: "",
    confirmPassword: "",
    agreeTerms: false,
  });
  const [termsRejected, setTermsRejected] = useState(false);
  const [tracking, setTracking] = useState<SignupTracking>({
    referralCode: null,
    redirect: null,
    utmSource: null,
    utmMedium: null,
    utmCampaign: null,
  });
  const { errors, validate, clearError } = useValidator({
    store: form,
    schema: signupSchema,
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const redirect = params.get("redirect");

    const email = params.get("email");
    if (email) setForm((current) => ({ ...current, email }));
    setTracking({
      referralCode: params.get("ref_v1") || null,
      redirect: safeRedirect(redirect),
      utmSource: params.get("utm_source"),
      utmMedium: params.get("utm_medium"),
      utmCampaign: params.get("utm_campaign"),
    });
  }, []);

  useEffect(() => {
    router.prefetch("/auth/verify-otp");
    router.prefetch(copy.switchPath);
  }, [router, copy.switchPath]);

  const setFormFields = <K extends keyof typeof form>(
    key: K,
    value: (typeof form)[K],
  ) => {
    if (register.isError) register.reset();
    setForm((current) => ({ ...current, [key]: value }));
    if (key === "agreeTerms") setTermsRejected(false);
    else clearError(key as keyof SignupFields);
  };

  const { google } = useSocialSignIn(tracking.redirect, () => {
    if (copy.markOrganizationIntent) {
      document.cookie =
        "auth_org_intent=true; path=/; max-age=600; SameSite=Lax";
    }
  });

  const register = useMutation({
    mutationFn: async (
      registration: ReturnType<typeof normalizeRegistrationInput>,
    ) => {
      const response = await fetch("/api/auth/register-pending", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...registration,
          confirmPassword: undefined,
          referralCode: tracking.referralCode,
          utm_source: tracking.utmSource,
          utm_medium: tracking.utmMedium,
          utm_campaign: tracking.utmCampaign,
          user_agent:
            typeof navigator !== "undefined" ? navigator.userAgent : undefined,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? response.statusText);
      return registration;
    },
    onSuccess: (registration) => {
      toast({
        title: "Check your email!",
        description: copy.codeSentDescription,
      });
      router.push(
        withQuery("/auth/verify-otp", {
          email: registration.email,
          redirect: tracking.redirect,
          // Lets "Change email" return to the organization form.
          type:
            registration.accountType === "organization"
              ? registration.accountType
              : null,
        }),
      );
    },
  });

  const loadingType = register.isPending
    ? "manual"
    : google.isPending
      ? "google"
      : null;

  const handleGoogleSignIn = () => {
    if (!loadingType) google.mutate();
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (loadingType) return;

    const fieldsValid = validate();
    setTermsRejected(!form.agreeTerms);
    if (!fieldsValid || !form.agreeTerms) return;

    const registration = normalizeRegistrationInput({
      accountType: copy.accountType,
      email: form.email,
      password: form.password,
      confirmPassword: form.confirmPassword,
    });

    toast(copy.creating);
    register.mutate(registration);
  };

  return {
    user,
    form,
    setFormFields,
    errors,
    termsError: termsRejected
      ? "Accept the terms and privacy policy to continue."
      : undefined,
    submitError: register.error?.message ?? null,
    loadingType,
    redirect: tracking.redirect,
    /** Carried to the other sign-up page so an invitation survives the switch. */
    switchHref: withQuery(copy.switchPath, {
      redirect: tracking.redirect,
      ref_v1: tracking.referralCode,
      utm_source: tracking.utmSource,
      utm_medium: tracking.utmMedium,
      utm_campaign: tracking.utmCampaign,
    }),
    handleGoogleSignIn,
    handleSubmit,
  };
}
