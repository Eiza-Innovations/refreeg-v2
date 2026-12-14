"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import {
  addWishlistItem,
  updateWishlistItem,
} from "@/actions/wishlists/wishlist-actions";
import { Icons } from "@/components/layout/Icons";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogTitle } from "@/components/ui/dialog";
import { ResponsiveDialogContent } from "@/components/ui/responsive-dialog-content";
import { CalloutBanner } from "@/components/ui/callout-banner";
import { ItemPhotoField } from "@/components/wishlist/item-photo-field";
import { useValidator } from "@/hooks/use-validator";
import { toast } from "@/hooks/use-toast";
import { formatThousands } from "@/lib/format-number-input";
import { wishlistItemSchema } from "@/lib/schemas/wishlist.schema";
import { uploadWishlistItemImage } from "@/lib/wishlist/item-image-upload";
import {
  previewItemPricing,
  COMMISSION_COPY,
  isCommissionPricedItem,
} from "@/lib/wishlist/commission-ui";
import { formatNaira } from "@/components/giving/format";
import type { WishlistItem } from "@/types";
import { cn } from "@/lib/utils";

const label =
  "text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/55";

export interface ItemEditorSheetProps {
  wishlistId: string;
  item: WishlistItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (item: WishlistItem) => void;
}

export function ItemEditorSheet({
  wishlistId,
  item,
  open,
  onOpenChange,
  onSaved,
}: ItemEditorSheetProps) {
  const editing = Boolean(item);
  const priceLocked = Boolean(item && item.contributed > 0);

  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", price: "", note: "" });
  const [imageUrl, setImageUrl] = useState("");

  // For a locked deduction-priced item, show the commission still to be deducted
  // (budget minus what was already collected) and the payout the creator is on
  // track to receive when the item fills. For an unfunded item being edited,
  // preview from the price being typed. The price input always holds the
  // ORIGINAL price; it is never fed back from the target.
  const storedTarget = item ? (item.funding_target ?? item.price) : 0;
  const storedBudget = item ? (item.commission_amount ?? 0) : 0;
  const storedCollected = item ? (item.commission_collected ?? 0) : 0;
  const livePreview = previewItemPricing(Number(form.price) || 0);
  const commissionToShow = priceLocked
    ? Math.max(storedBudget - storedCollected, 0)
    : livePreview.commission;
  const targetToShow = priceLocked ? storedTarget : livePreview.fundingTarget;
  const payoutToShow = priceLocked
    ? Math.max(storedTarget - storedBudget, 0)
    : livePreview.creatorNet;
  const showCommissionDisclosure = priceLocked
    ? isCommissionPricedItem(item ?? {})
    : livePreview.enabled;

  useEffect(() => {
    if (!open) return;

    setServerError(null);
    setPhotoError(null);
    setForm({
      name: item?.name ?? "",
      price: item ? String(item.price) : "",
      note: item?.note ?? "",
    });
    setImageUrl(item?.image_url ?? "");
  }, [open, item]);

  // Validate name/price/note with the schema. The photo is checked separately
  // in save() (always required) rather than through the schema so that opening
  // the sheet on a legacy no-image item doesn't flag the photo field before the
  // owner has a chance to add one — the block fires only on Save.
  const itemFieldsSchema = wishlistItemSchema.omit({ imageUrl: true });
  const { errors, validate, clearError } = useValidator({
    store: {
      name: form.name,
      price: Number(form.price) || 0,
      note: form.note,
    },
    schema: itemFieldsSchema,
  });

  const handleFile = async (file: File) => {
    setUploading(true);

    try {
      const result = await uploadWishlistItemImage(
        file,
        editing && item ? item.id : undefined,
      );

      if (!result.success) {
        toast({ title: result.error });
        return;
      }

      setImageUrl(result.key);
      setPhotoError(null);
    } catch {
      toast({ title: "Upload failed. Please try again." });
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    setServerError(null);

    if (!validate()) return;

    // Every item must have a photo to be saved — new items and existing ones
    // alike. This matches the backend, which rejects any update that would
    // leave the item without an image. There is no "optional" path here.
    if (!imageUrl.trim()) {
      setPhotoError("Add a photo to save this item.");
      return;
    }
    setPhotoError(null);

    setSaving(true);

    try {
      const result =
        editing && item
          ? await updateWishlistItem(item.id, {
              name: form.name,
              ...(priceLocked ? {} : { price: Number(form.price) }),
              note: form.note || undefined,
              imageUrl: imageUrl || null,
            })
          : await addWishlistItem(wishlistId, {
              name: form.name,
              price: Number(form.price),
              note: form.note || undefined,
              imageUrl: imageUrl || null,
            });

      if (!result.success || !result.data) {
        setServerError(result.error || "Could not save the item");
        return;
      }

      onSaved(result.data);
      onOpenChange(false);
    } catch {
      setServerError("Could not save the item. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent className="max-h-[92vh] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden border-none bg-transparent p-0 shadow-none sm:max-w-[452px] [&>button]:hidden">
        <DialogTitle className="sr-only">
          {editing ? `Edit ${item?.name}` : "Add an item"}
        </DialogTitle>

        <div className="rounded-3xl bg-surface p-6 sm:p-7">
          <div className="flex items-start justify-between gap-4 border-b border-hairline pb-4">
            <p className="font-fraunces text-xl text-ink">
              {editing ? "Edit item" : "Add an item"}
            </p>

            <DialogClose
              className="rounded-full p-1 text-ink/60 transition-colors hover:bg-ink/5 hover:text-ink"
              aria-label="Close"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </DialogClose>
          </div>

          {priceLocked && (
            <div className="mt-4">
              <CalloutBanner
                variant="gold"
                title="This item has contributions, so its price is locked"
                description={`${formatNaira(item?.contributed ?? 0)} has been given toward it. The name, photo and note can still change.`}
              />
            </div>
          )}

          <div className="mt-5">
            <ItemPhotoField
              index={0}
              imageUrl={imageUrl}
              uploading={uploading}
              required
              error={photoError ?? undefined}
              onPick={handleFile}
              onRemove={() => {
                setImageUrl("");
                // A photo is always required to save, so removing it must
                // surface the replacement prompt immediately.
                setPhotoError("Add a photo to save this item.");
              }}
            />
          </div>

          <label htmlFor="editor-name" className={cn(label, "mt-5 block")}>
            Item name
          </label>

          <input
            id="editor-name"
            value={form.name}
            maxLength={140}
            onChange={(e) => {
              setForm({ ...form, name: e.target.value });
              clearError("name");
            }}
            placeholder="A new study desk"
            className="mt-2 h-12 w-full rounded-md border border-hairline bg-surface px-4 text-[15px] text-ink outline-none focus:border-ink/40"
          />

          {errors.name && (
            <p className="mt-2 text-sm font-medium text-rust" role="alert">
              {errors.name}
            </p>
          )}

          <label htmlFor="editor-price" className={cn(label, "mt-5 block")}>
            Price (₦)
            {priceLocked && (
              <span className="ml-2 normal-case text-ink/40">
                locked at {formatNaira(item?.price ?? 0)}
              </span>
            )}
          </label>

          <input
            id="editor-price"
            type="text"
            inputMode="decimal"
            disabled={priceLocked}
            value={formatThousands(form.price, true)}
            onChange={(e) => {
              setForm({ ...form, price: e.target.value.replaceAll(",", "") });
              clearError("price");
            }}
            placeholder="80,000"
            className="mt-2 h-12 w-full rounded-md border border-hairline bg-surface px-4 text-[15px] text-ink outline-none focus:border-ink/40 disabled:cursor-not-allowed disabled:bg-bone disabled:text-ink/50"
          />

          {errors.price && (
            <p className="mt-2 text-sm font-medium text-rust" role="alert">
              {errors.price}
            </p>
          )}

          {showCommissionDisclosure && (
            <div className="mt-3 rounded-lg border border-hairline bg-bone/40 p-3 text-[13px] text-ink/75">
              <p>{COMMISSION_COPY}</p>
              <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 font-medium text-ink">
                <span>
                  Commission deducted:{" "}
                  <span className="tabular-nums">
                    {formatNaira(commissionToShow)}
                  </span>
                </span>
                {/* <span>
                  Givers fund:{" "}
                  <span className="tabular-nums">
                    {formatNaira(targetToShow)}
                  </span>
                </span> */}
                <span>
                  You receive:{" "}
                  <span className="tabular-nums">
                    {formatNaira(payoutToShow)}
                  </span>
                </span>
              </div>
              {/* <Link
                href="/crowdfund/fees"
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-block text-[12px] font-medium text-blue-accent underline underline-offset-2"
              >
                See our fee policy
              </Link> */}
            </div>
          )}

          <label htmlFor="editor-note" className={cn(label, "mt-5 block")}>
            Note <span className="normal-case text-ink/40">(optional)</span>
          </label>

          <textarea
            id="editor-note"
            value={form.note}
            maxLength={280}
            rows={2}
            onChange={(e) => setForm({ ...form, note: e.target.value })}
            placeholder="Say why you'd love it, or anything givers should know."
            className="mt-2 w-full rounded-md border border-hairline bg-surface px-4 py-3 text-[15px] text-ink outline-none focus:border-ink/40"
          />

          {errors.note && (
            <p className="mt-2 text-sm font-medium text-rust" role="alert">
              {errors.note}
            </p>
          )}

          {serverError && (
            <p className="mt-4 text-sm font-medium text-rust" role="alert">
              {serverError}
            </p>
          )}

          <Button
            variant="ink"
            onClick={save}
            disabled={saving || uploading}
            aria-busy={saving}
            className="mt-6 h-12 w-full rounded-xl text-[15px] font-semibold"
          >
            {saving ? (
              <>
                <Icons.spinner className="mr-2 h-4 w-4 animate-spin" />
                Saving…
              </>
            ) : editing ? (
              "Save changes"
            ) : (
              "Add item"
            )}
          </Button>
        </div>
      </ResponsiveDialogContent>
    </Dialog>
  );
}
