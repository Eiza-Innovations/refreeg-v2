"use client";

import { useState } from "react";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { largeFieldClass } from "@/components/ui/field-styles";
import { Small } from "@/components/marketing/Typography";
import { useSendEizaSupplyCode } from "@/hooks/use-eiza-supply";
import { cn } from "@/lib/utils";
import type { SupplyCodeFieldProps } from "@/types/eiza-supply-types";

/** The emailed 6-digit code that stands in for 2FA on supply changes. */
export function SupplyCodeField({
  id,
  value,
  error,
  disabled,
  onChange,
}: SupplyCodeFieldProps) {
  const send = useSendEizaSupplyCode();
  const [sendError, setSendError] = useState<string>();

  const sendCode = () => {
    setSendError(undefined);
    send.mutate(undefined, {
      onSuccess: (result) => setSendError(result.error),
      onError: (failure) => setSendError(failure.message),
    });
  };

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>Your 2FA code</Label>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/40" />
          <Input
            id={id}
            value={value}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="6-digit code"
            disabled={disabled}
            onChange={(event) =>
              onChange(event.target.value.replace(/\D/g, ""))
            }
            className={cn(largeFieldClass, "pl-9 tracking-[0.2em]")}
          />
        </div>
        <Button
          type="button"
          variant="surface"
          className="h-11 rounded-xl"
          onClick={sendCode}
          disabled={disabled || send.isPending}
        >
          {send.isPending ? "Sending…" : "Send code"}
        </Button>
      </div>
      {send.data?.success && !error && (
        <Small className="block text-forest">Code sent to your email.</Small>
      )}
      <FieldError message={error ?? sendError} />
    </div>
  );
}
