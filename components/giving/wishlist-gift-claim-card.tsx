"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { Heading, P } from "@/components/marketing/Typography";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useValidator } from "@/hooks/use-validator";
import { wishlistGiftClaimSchema } from "@/lib/schemas/wishlist.schema";
import {
  claimWishlistGifts,
  requestWishlistGiftClaim,
} from "@/actions/wishlists/wishlist-claim-actions";

export function WishlistGiftClaimCard() {
  const router = useRouter();
  const id = useId();
  const [form, setForm] = useState({ code: "" });
  const [codeSent, setCodeSent] = useState(false);
  const { errors, validate, clearError } = useValidator({
    store: form,
    schema: wishlistGiftClaimSchema,
  });

  const claim = useMutation({
    mutationFn: claimWishlistGifts,
    onSuccess(result) {
      if (!result.success) return;
      setForm({ code: "" });
      setCodeSent(false);
      router.refresh();
    },
  });

  const request = useMutation({
    mutationFn: requestWishlistGiftClaim,
    onSuccess(result) {
      if (!result.success) return;
      setCodeSent(true);
      setForm({ code: "" });
      clearError("code");
      claim.reset();
    },
  });

  const busy = request.isPending || claim.isPending;
  const requestError =
    request.data?.success === false
      ? request.data.error
      : request.error?.message;
  const claimError =
    claim.data?.success === false ? claim.data.error : claim.error?.message;

  return (
    <section
      aria-labelledby={`${id}-heading`}
      className="rounded-2xl border border-hairline bg-surface p-5 shadow-subtle"
    >
      <Heading as="h2" size="card" id={`${id}-heading`}>
        Gave to a wishlist as a guest?
      </Heading>
      <P className="mt-2 text-ink/70">
        Add completed gifts sent using your account email to your giving
        history. Named gifts may also appear on your public profile. Anonymous
        gifts stay anonymous.
      </P>

      {codeSent && (
        <form
          className="mt-4 space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (validate() && !busy) claim.mutate(form);
          }}
        >
          <div role="status">
            <P className="text-forest">
              Check your account email for a code that expires in 10 minutes.
            </P>
          </div>
          <Label htmlFor={`${id}-code`}>Email confirmation code</Label>
          <Input
            id={`${id}-code`}
            value={form.code}
            onChange={(event) => {
              setForm({ code: event.target.value });
              clearError("code");
            }}
            autoComplete="one-time-code"
            autoCapitalize="none"
            spellCheck={false}
            disabled={busy}
            aria-invalid={Boolean(errors.code)}
            aria-describedby={`${id}-error`}
          />
          <div id={`${id}-error`}>
            <FieldError message={errors.code || claimError} />
          </div>
          <Button
            type="submit"
            variant="ink"
            disabled={busy}
            className="w-full sm:w-auto"
          >
            {claim.isPending ? "Claiming gifts…" : "Confirm and claim gifts"}
          </Button>
        </form>
      )}

      {claim.data?.success && (
        <div role="status" className="mt-3 text-sm text-forest">
          {claim.data.count === 0
            ? "No unclaimed completed gifts were found for your email."
            : `${claim.data.count} guest ${claim.data.count === 1 ? "gift added" : "gifts added"} to your giving history.`}
        </div>
      )}

      <Button
        type="button"
        variant="outline"
        className="mt-3 w-full sm:w-auto"
        disabled={busy}
        onClick={() => {
          if (!busy) request.mutate();
        }}
      >
        {request.isPending
          ? "Sending code…"
          : codeSent
            ? "Resend code"
            : "Email me a claim code"}
      </Button>
      <FieldError message={requestError} />
    </section>
  );
}
