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
import { fieldClass } from "@/components/ui/field-styles";
import { useToast } from "@/hooks/use-toast";
import { SAVED_AUDIENCES_KEY } from "@/hooks/use-saved-audiences";
import { describeAudience } from "@/lib/email/audience-label";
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
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const save = useMutation({
    mutationFn: () => saveAudience({ name, spec }),
    onSuccess: (result) => {
      if (!result.success) {
        setError(result.error ?? null);
        return;
      }
      queryClient.invalidateQueries({ queryKey: SAVED_AUDIENCES_KEY });
      toast({ title: `Saved “${name.trim()}”` });
      setName("");
      onClose();
    },
    onError: (failure) => setError(failure.message),
  });

  const handleSave = () => {
    setError(null);
    const parsed = savedAudienceSchema.safeParse({ name, spec });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    if (!save.isPending) save.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Save this audience</DialogTitle>
          <DialogDescription>{describeAudience(spec)}</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="saved-audience-name">Name</Label>
          <Input
            id="saved-audience-name"
            className={fieldClass}
            value={name}
            maxLength={SEGMENT_NAME_MAX}
            placeholder="Lagos donors"
            onChange={(event) => setName(event.target.value)}
          />
          <FieldError message={error ?? undefined} />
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
