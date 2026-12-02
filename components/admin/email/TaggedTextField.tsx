"use client";

import { useRef } from "react";
import { Braces } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  fieldClass,
  menuContentClass,
  selectItemClass,
} from "@/components/ui/field-styles";
import { Textarea } from "@/components/ui/textarea";
import { emailMergeTagOptions } from "@/lib/options/email-merge-tag.options";
import type { TaggedTextFieldProps } from "@/types/email-types";

/** A text input with a menu that inserts merge tags at the cursor. */
export function TaggedTextField({
  id,
  label,
  value,
  maxLength,
  multiline,
  error,
  onChange,
}: TaggedTextFieldProps) {
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);

  const insertTag = (tag: string) => {
    const token = `{${tag}}`;
    const start = ref.current?.selectionStart ?? value.length;
    const end = ref.current?.selectionEnd ?? value.length;
    onChange(value.slice(0, start) + token + value.slice(end));
    requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(
        start + token.length,
        start + token.length,
      );
    });
  };

  const fieldProps = {
    id,
    className: fieldClass,
    ref,
    value,
    maxLength,
    onChange: (
      event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
    ) => onChange(event.target.value),
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="h-7 gap-1 px-2">
              <Braces className="h-3.5 w-3.5" aria-hidden /> Insert tag
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className={menuContentClass}>
            {emailMergeTagOptions.map((option) => (
              <DropdownMenuItem
                key={option.value}
                className={selectItemClass}
                onSelect={() => insertTag(option.value)}
              >
                {option.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {multiline ? (
        <Textarea rows={4} {...fieldProps} />
      ) : (
        <Input {...fieldProps} />
      )}
      <FieldError message={error} />
    </div>
  );
}
