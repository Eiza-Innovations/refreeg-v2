"use client";

import { Trash2 } from "lucide-react";

import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { inputClass, labelClass } from "@/components/wishlist/form-classes";
import { ItemPhotoField } from "@/components/wishlist/item-photo-field";
import { formatNaira } from "@/components/giving/format";
import { formatThousands } from "@/lib/format-number-input";
import type { ItemRow, RowFieldErrors } from "@/lib/wishlist/item-rows";
import {
  previewItemPricing,
  COMMISSION_COPY,
} from "@/lib/wishlist/commission-ui";
import { cn } from "@/lib/utils";

export interface ItemRowCardProps {
  index: number;
  row: ItemRow;
  errors?: RowFieldErrors;
  removable: boolean;
  removeDisabled: boolean;
  onChange: (patch: Partial<ItemRow>) => void;
  onRemove: () => void;
  onPickImage: (file: File) => void;
  onRemoveImage: () => void;
}

export function ItemRowCard({
  index,
  row,
  errors,
  removable,
  removeDisabled,
  onChange,
  onRemove,
  onPickImage,
  onRemoveImage,
}: ItemRowCardProps) {
  // Live commission + payout preview for the price being typed. The price input
  // always holds the ORIGINAL price; the creator sees the 5% deduction and their
  // 95% payout without anything being fed back into the field.
  const livePreview = previewItemPricing(Number(row.price) || 0);

  return (
    <div className="rounded-lg border border-hairline bg-surface p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <p className={labelClass}>Item {index + 1}</p>
        {removable ? (
          <button
            type="button"
            onClick={onRemove}
            disabled={removeDisabled}
            className="flex items-center gap-1 text-xs font-semibold text-rust transition-colors hover:text-rust/80 disabled:opacity-50"
            aria-label={`Remove item ${index + 1}`}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Remove
          </button>
        ) : null}
      </div>

      <div className="mt-3 space-y-4">
        <ItemPhotoField
          index={index}
          imageUrl={row.imageUrl}
          uploading={row.uploading}
          required
          error={errors?.image}
          onPick={onPickImage}
          onRemove={onRemoveImage}
        />

        <div className="space-y-2">
          <Label htmlFor={`item-name-${index}`} className={labelClass}>
            Item name <span className="text-rust">*</span>
          </Label>
          <Input
            id={`item-name-${index}`}
            value={row.name}
            maxLength={140}
            aria-label={`Item name ${index + 1}`}
            onChange={(e) => onChange({ name: e.target.value })}
            placeholder="A new study desk"
            className={cn(inputClass, errors?.name && "border-rust")}
          />
          <FieldError message={errors?.name} />
        </div>

        <div className="space-y-2">
          <Label htmlFor={`item-price-${index}`} className={labelClass}>
            Price (₦) <span className="text-rust">*</span>
          </Label>
          <Input
            id={`item-price-${index}`}
            type="text"
            inputMode="decimal"
            value={formatThousands(row.price, true)}
            aria-label={`Price (₦) ${index + 1}`}
            onChange={(e) =>
              onChange({ price: e.target.value.replaceAll(",", "") })
            }
            placeholder="80,000"
            className={cn(inputClass, errors?.price && "border-rust")}
          />
          <FieldError message={errors?.price} />
        </div>

        {livePreview.enabled && Number(row.price) > 0 && (
          <div className="rounded-lg border border-hairline bg-bone/40 p-3 text-[13px] text-ink/75">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-medium text-ink">
              <span>You receive:</span>
              <span className="tabular-nums">
                {formatNaira(livePreview.creatorNet)}
              </span>
              <span className="font-normal text-ink/50">
                (RefreeG deducts a {formatNaira(livePreview.commission)}{" "}
                commission from what this item raises)
              </span>
            </div>
            <p className="mt-1 text-[12px] leading-5 text-ink/55">
              {COMMISSION_COPY}
            </p>
          </div>
        )}

        <div className="space-y-2">
          <Label htmlFor={`item-note-${index}`} className={labelClass}>
            Note about this item{" "}
            <span className="font-normal text-ink/50">(optional)</span>
          </Label>
          <Textarea
            id={`item-note-${index}`}
            value={row.note}
            maxLength={280}
            rows={2}
            onChange={(e) => onChange({ note: e.target.value })}
            placeholder="Say why you'd love it, or anything givers should know."
            className="premium-input sm:text-base"
          />
        </div>
      </div>
    </div>
  );
}
