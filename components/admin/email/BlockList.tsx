"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Eyebrow } from "@/components/ui/eyebrow";
import {
  menuContentClass,
  selectItemClass,
} from "@/components/ui/field-styles";
import { FieldError } from "@/components/ui/field-error";
import { ButtonBlockField } from "@/components/admin/email/ButtonBlockField";
import { ImageBlockField } from "@/components/admin/email/ImageBlockField";
import { TaggedTextField } from "@/components/admin/email/TaggedTextField";
import {
  blockErrorKey,
  blockFieldId,
  blockLabel,
} from "@/lib/email/block-field";
import { emailBlockOptions } from "@/lib/options/email-block.options";
import {
  BLOCKS_MAX,
  HEADING_MAX,
  PARAGRAPH_MAX,
} from "@/lib/schemas/email-announcement.schema";
import type { BlockListProps, EmailBlock } from "@/types/email-types";

export function BlockList({
  blocks,
  errors,
  onAdd,
  onUpdate,
  onMove,
  onRemove,
}: BlockListProps) {
  const renderField = (block: EmailBlock, index: number) => {
    const onChange = (patch: Partial<EmailBlock>) => onUpdate(index, patch);
    switch (block.type) {
      case "heading":
      case "paragraph":
        return (
          <TaggedTextField
            id={blockFieldId(block.id, "text")}
            label={blockLabel(block.type)}
            value={block.text}
            multiline={block.type === "paragraph"}
            maxLength={block.type === "heading" ? HEADING_MAX : PARAGRAPH_MAX}
            error={errors[blockErrorKey(index, "text")]}
            onChange={(text) => onChange({ text })}
          />
        );
      case "image":
        return (
          <ImageBlockField
            block={block}
            index={index}
            errors={errors}
            onChange={onChange}
          />
        );
      case "button":
        return (
          <ButtonBlockField
            block={block}
            index={index}
            errors={errors}
            onChange={onChange}
          />
        );
    }
  };

  return (
    <div className="space-y-3">
      {blocks.map((block, index) => (
        <div
          key={block.id}
          className="space-y-3 rounded-xl border border-hairline bg-bone/40 p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <Eyebrow>{blockLabel(block.type)}</Eyebrow>
            <div className="flex gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label="Move up"
                disabled={index === 0}
                onClick={() => onMove(index, -1)}
              >
                <ArrowUp className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label="Move down"
                disabled={index === blocks.length - 1}
                onClick={() => onMove(index, 1)}
              >
                <ArrowDown className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label="Remove block"
                onClick={() => onRemove(index)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
          {renderField(block, index)}
        </div>
      ))}

      <FieldError message={errors.blocks} />

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="surface"
            className="gap-2"
            disabled={blocks.length >= BLOCKS_MAX}
          >
            <Plus className="h-4 w-4" /> Add block
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className={menuContentClass}>
          {emailBlockOptions.map((option) => (
            <DropdownMenuItem
              key={option.value}
              className={selectItemClass}
              onSelect={() => onAdd(option.value)}
            >
              {option.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
