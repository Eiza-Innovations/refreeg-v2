"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { saveAudience } from "@/actions/admin/email-audience-actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { dialogContentClass, fieldClass } from "@/components/ui/field-styles";
import { useToast } from "@/hooks/use-toast";
import { SAVED_AUDIENCES_KEY } from "@/hooks/use-saved-audiences";
import { useValidator } from "@/hooks/use-validator";
import { describeAudience } from "@/lib/email/audience-spec";
import {
  SEGMENT_NAME_MAX,
  savedAudienceSchema,
} from "@/lib/schemas/email-audience.schema";
import type { SaveAudienceDialogProps } from "@/types/email-audience-types";

export function SaveAudienceDialog({
  open,
  spec,
  onClose,
}: SaveAudienceDialogProps) {
  const [form, setForm] = useState({ name: "" });
  const [submitError, setSubmitError] = useState<string | null>(null);
  const { errors, validate, clearError } = useValidator({
    store: { ...form, spec },
    schema: savedAudienceSchema,
  });
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const setFormFields = (key: keyof typeof form, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    clearError(key);
  };

  const save = useMutation({
    mutationFn: () => saveAudience({ ...form, spec }),
    onSuccess: ({ success, error }) => {
      if (!success) {
        setSubmitError(error ?? null);
        return;
      }
      queryClient.invalidateQueries({ queryKey: SAVED_AUDIENCES_KEY });
      toast({ title: `Saved “${form.name.trim()}”` });
      setForm({ name: "" });
      onClose();
    },
    onError: (failure) => setSubmitError(failure.message),
  });

  const handleSave = () => {
    setSubmitError(null);
    if (!validate() || save.isPending) return;
    save.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className={dialogContentClass}>
        <DialogHeader>
          <DialogTitle>Save this audience</DialogTitle>
          <DialogDescription>{describeAudience(spec)}</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="saved-audience-name">Name</Label>
          <Input
            id="saved-audience-name"
            className={fieldClass}
            value={form.name}
            maxLength={SEGMENT_NAME_MAX}
            placeholder="Lagos donors"
            onChange={(event) => setFormFields("name", event.target.value)}
          />
          <FieldError
            message={errors.name ?? errors.spec ?? submitError ?? undefined}
          />
        </div>
        <DialogFooter>
          <Button variant="surface" onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button variant="ink" onClick={handleSave} disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save audience"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
