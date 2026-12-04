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

  // For a locked commission-priced item, show the actual stored commission budget
  // (legacy partial may be less than 5% of full price). For an unfunded item being
  // edited, preview commission from the price being typed. The price input always
  // holds the ORIGINAL price; the adjusted target is never fed back into it.
  const storedCommission = item ? (item.commission_amount ?? 0) : 0;
  const storedTarget = item ? (item.funding_target ?? item.price) : 0;
  const livePreview = previewItemPricing(Number(form.price) || 0);
  const commissionToShow = priceLocked
    ? storedCommission
    : livePreview.commission;
  const targetToShow = priceLocked ? storedTarget : livePreview.fundingTarget;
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
  // in save() because the requirement is conditional: a brand-new item always
  // needs a photo; an existing item that already has one can't be cleared
  // without a replacement; a legacy item without a photo may still be edited
  // (and have a photo added any time). Validating imageUrl through the schema
  // would flag a legacy no-image item the moment the sheet opens, so it is
  // omitted here and enforced by the runtime check below.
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

    // Photo requirement, conditional on the item's state:
    //   - new item: a photo is always required;
    //   - existing item that already has a photo: can't be cleared without a
    //     replacement (matches the backend "no clear without replacement" rule);
    //   - legacy existing item without a photo: may be saved with name/price/
    //     note edits — the owner can add a photo any time.
    const hadImage = Boolean(item?.image_url);
    const requiresImage = !editing || hadImage;
    if (requiresImage && !imageUrl.trim()) {
      setPhotoError(
        hadImage
          ? "Add a replacement photo before removing this item's image."
          : "Add a photo for every item.",
      );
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
              required={!editing || Boolean(item?.image_url)}
              error={photoError ?? undefined}
              onPick={handleFile}
              onRemove={() => {
                setImageUrl("");
                // A new item, or an existing item that had a photo, needs a
                // replacement before it can be saved — surface that the moment
                // the photo is removed. A legacy no-image item has nothing to
                // remove, so clear any stale error.
                if (!editing) {
                  setPhotoError("Add a photo for every item.");
                } else if (item?.image_url) {
                  setPhotoError(
                    "Add a replacement photo before removing this item's image.",
                  );
                } else {
                  setPhotoError(null);
                }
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
                  Commission:{" "}
                  <span className="tabular-nums">
                    {formatNaira(commissionToShow)}
                  </span>
                </span>
                <span>
                  Funding target:{" "}
                  <span className="tabular-nums">
                    {formatNaira(targetToShow)}
                  </span>
                </span>
                {!priceLocked && (
                  <span>
                    You receive:{" "}
                    <span className="tabular-nums">
                      {formatNaira(Number(form.price) || 0)}
                    </span>
                  </span>
                )}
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
