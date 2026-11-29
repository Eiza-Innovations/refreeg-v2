"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Gift, Landmark } from "lucide-react";

import { deleteWishlistItem } from "@/actions/wishlists/wishlist-actions";
import { Icons } from "@/components/layout/Icons";
import { Button } from "@/components/ui/button";
import { CalloutBanner } from "@/components/ui/callout-banner";
import { EmptyState } from "@/components/ui/empty-state";
import { Eyebrow } from "@/components/ui/eyebrow";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ContributeSheet } from "@/components/wishlist/contribute-sheet";
import { ItemEditorSheet } from "@/components/wishlist/item-editor-sheet";
import { OwnerToolbar } from "@/components/wishlist/owner-toolbar";
import { ShareLinkRow } from "@/components/wishlist/share-link-row";
import { WishlistSaveButton } from "@/components/wishlist/wishlist-save-button";
import { WishlistItemCard } from "@/components/wishlist/wishlist-item-card";
import { WishlistSummaryPanel } from "@/components/wishlist/wishlist-summary-panel";
import { toast } from "@/hooks/use-toast";
import { formatNaira } from "@/components/giving/format";
import { scheduleWishlistGiftReminder } from "@/lib/wishlist/gift-reminder";
import { sortWishlistItemsByProgress } from "@/lib/wishlist/remaining";
import type {
  Wishlist,
  WishlistItem,
  WishlistOwnerPayoutState,
  WishlistWithItems,
} from "@/types";

/** Gap between the sidebar blocks (Tailwind gap-6 = 24px). */
const ASIDE_GAP = 24;
/**
 * The givers card never shrinks below this on desktop. Below it the heading
 * would spill out of the card; a very short wishlist (one or two items) is the
 * only case where the card can end a little past the last item.
 */
const GIVERS_MIN_HEIGHT = 160;

export interface WishlistViewProps {
  wishlist: WishlistWithItems;
  ownerUsername: string;
  viewerIsOwner: boolean;
  ownerPayoutReady?: boolean;
  ownerPayoutState?: WishlistOwnerPayoutState;
  initialSaved?: boolean;
  viewer: {
    id: string;
    name: string;
    email: string;
    defaultAnonymous?: boolean;
  } | null;
  seasonal: boolean;
  givers?: React.ReactNode;
  /** Restored from ?item=&amount= after the post-login redirect. */
  initialGift?: { itemId: string; amount?: number } | null;
}

export function WishlistView({
  wishlist: initialWishlist,
  ownerUsername,
  viewerIsOwner,
  ownerPayoutReady = true,
  ownerPayoutState,
  initialSaved = false,
  viewer,
  seasonal,
  givers,
  initialGift,
}: WishlistViewProps) {
  const [wishlist, setWishlist] = useState(initialWishlist);
  const [items, setItems] = useState<WishlistItem[]>(() =>
    sortWishlistItemsByProgress(initialWishlist.items),
  );
  const [giveItem, setGiveItem] = useState<WishlistItem | null>(() => {
    if (!initialGift) return null;
    return (
      initialWishlist.items.find((item) => item.id === initialGift.itemId) ??
      null
    );
  });
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorItem, setEditorItem] = useState<WishlistItem | null>(null);
  const [deleteItem, setDeleteItem] = useState<WishlistItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const itemsColRef = useRef<HTMLDivElement>(null);
  const asideTopRef = useRef<HTMLDivElement>(null);
  const [giversMax, setGiversMax] = useState<number | null>(null);

  useEffect(() => {
    scheduleWishlistGiftReminder();
  }, []);

  // Desktop: cap the givers card so its bottom never passes the bottom of the
  // last item card. The card scrolls inside once it reaches that height. The
  // cap is exposed as a CSS variable that WishlistGivers reads.
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");

    const measure = () => {
      const col = itemsColRef.current;
      const top = asideTopRef.current;
      if (!desktop.matches || !col || !top) {
        setGiversMax(null);
        return;
      }
      setGiversMax(
        Math.max(
          col.offsetHeight - top.offsetHeight - ASIDE_GAP,
          GIVERS_MIN_HEIGHT,
        ),
      );
    };

    measure();
    const observer = new ResizeObserver(measure);
    if (itemsColRef.current) observer.observe(itemsColRef.current);
    if (asideTopRef.current) observer.observe(asideTopRef.current);
    desktop.addEventListener("change", measure);
    return () => {
      observer.disconnect();
      desktop.removeEventListener("change", measure);
    };
  }, []);

  const archived = wishlist.status === "archived";
  const payoutState: WishlistOwnerPayoutState =
    ownerPayoutState ?? (ownerPayoutReady ? "ready" : "bank_missing");
  const payoutNotice =
    payoutState === "kyc_pending"
      ? {
          title: "Identity verification isn't finished",
          description:
            "Your gifts still come through and collect on RefreeG for now. Finish verification in Settings and they split straight to your bank account.",
          href: "/dashboard/settings/kyc",
          label: "Finish verification",
        }
      : {
          title: "Your bank account isn't added yet",
          description:
            "Your verification is done, so this is the last step. Gifts collect on RefreeG until you add a bank account in Settings, then they split straight to it.",
          href: "/dashboard/settings/bank",
          label: "Add your bank account",
        };
  const totalContributed = items.reduce(
    (sum, item) => sum + item.contributed,
    0,
  );

  const patchMeta = (patch: Partial<Wishlist>) =>
    setWishlist((current) => ({ ...current, ...patch }));

  const handleDelete = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (!deleteItem || deleting) return;
    setDeleting(true);
    try {
      const result = await deleteWishlistItem(deleteItem.id);
      if (!result.success) {
        toast({ title: result.error || "Could not remove the item" });
        return;
      }
      setItems((current) =>
        current.filter((entry) => entry.id !== deleteItem.id),
      );
      toast({ title: "Item removed" });
      setDeleteItem(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleSaved = (saved: WishlistItem) => {
    setItems((current) => {
      const exists = current.some((entry) => entry.id === saved.id);
      const updated = exists
        ? current.map((entry) => (entry.id === saved.id ? saved : entry))
        : [...current, saved];
      return sortWishlistItemsByProgress(updated);
    });
  };

  return (
    <section className="bg-cream">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
        <Eyebrow className="text-forest">
          {seasonal ? (
            <>
              The Refreeg holiday{" "}
              <span className="italic text-brand-blue">wishlist</span>
            </>
          ) : (
            <>
              A Refreeg <span className="italic text-brand-blue">wishlist</span>
            </>
          )}
        </Eyebrow>
        <h1 className="mt-3 font-fraunces text-3xl leading-tight tracking-tight text-ink sm:text-4xl">
          {wishlist.title}
        </h1>
        {wishlist.message && (
          <p className="mt-3 max-w-2xl text-[15px] leading-7 text-ink/60">
            {wishlist.message}
          </p>
        )}

        {archived && (
          <div className="mt-5">
            <CalloutBanner
              variant="neutral"
              title="This wishlist is archived"
              description="Everything stays visible, but giving is paused until the owner unarchives it."
            />
          </div>
        )}

        {viewerIsOwner && payoutState !== "ready" && (
          <div className="mt-5">
            <CalloutBanner
              variant="gold"
              icon={<Landmark className="mt-0.5 h-5 w-5 shrink-0" />}
              title={payoutNotice.title}
              description={payoutNotice.description}
              action={
                <Link
                  href={payoutNotice.href}
                  className="mt-0.5 shrink-0 text-sm font-semibold text-blue-accent hover:underline"
                >
                  {payoutNotice.label}
                </Link>
              }
            />
          </div>
        )}

        {viewerIsOwner && (
          <div className="mt-6">
            <OwnerToolbar
              wishlist={wishlist}
              totalContributed={totalContributed}
              onUpdated={(updated) =>
                patchMeta({ title: updated.title, message: updated.message })
              }
              onStatusChange={(status) => patchMeta({ status })}
              onAddItem={() => {
                setEditorItem(null);
                setEditorOpen(true);
              }}
            />
          </div>
        )}

        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px]">
          {/* lg:self-start keeps this column as tall as its own content. Without
              it the grid stretches it to the sidebar's height and the givers
              cap below could never be measured. */}
          <div ref={itemsColRef} className="space-y-4 lg:self-start">
            {items.length === 0 ? (
              <EmptyState
                variant="page"
                headingLevel={2}
                className="py-10"
                icon={<Gift className="h-7 w-7" />}
                title="No gifts listed yet"
                description={
                  viewerIsOwner
                    ? "Add the things you'd actually love, each with its price, then share the link."
                    : "Check back soon; the wishlist owner is still picking gifts."
                }
                action={
                  viewerIsOwner && !archived ? (
                    <Button
                      variant="ink"
                      onClick={() => {
                        setEditorItem(null);
                        setEditorOpen(true);
                      }}
                      className="h-11 rounded-xl px-5 text-sm font-semibold"
                    >
                      Add your first item
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              items.map((item) => (
                <WishlistItemCard
                  key={item.id}
                  item={item}
                  isOwner={viewerIsOwner}
                  archived={archived}
                  onGive={setGiveItem}
                  onEdit={(entry) => {
                    setEditorItem(entry);
                    setEditorOpen(true);
                  }}
                  onDelete={setDeleteItem}
                />
              ))
            )}
          </div>

          <aside
            className="flex flex-col gap-6"
            style={
              giversMax !== null
                ? ({ "--givers-max": `${giversMax}px` } as React.CSSProperties)
                : undefined
            }
          >
            <div ref={asideTopRef} className="flex flex-col gap-6">
              <WishlistSummaryPanel wishlist={{ ...wishlist, items }} />
              <ShareLinkRow
                slug={wishlist.slug}
                ownerUsername={ownerUsername}
              />
              {/* Save works for everyone; owners manage visibility in Edit details. */}
              <WishlistSaveButton
                wishlistId={wishlist.id}
                initialSaved={initialSaved}
              />
              {!wishlist.is_public && viewerIsOwner ? (
                <p className="rounded-xl border border-hairline bg-bone p-3 text-xs leading-5 text-ink/60">
                  This wishlist is private — only people with the link can open
                  it. Tick “Public wishlist” in Edit details to list it on
                  /wishlist and your profile.
                </p>
              ) : null}
            </div>
            {givers}
          </aside>
        </div>
      </div>

      {giveItem && (
        <ContributeSheet
          item={giveItem}
          items={items}
          wishlistTitle={wishlist.title}
          wishlistSlug={wishlist.slug}
          ownerUsername={ownerUsername}
          open
          onOpenChange={(open) => {
            if (!open) setGiveItem(null);
          }}
          viewer={viewer}
          initialAmount={initialGift?.amount}
        />
      )}

      <ItemEditorSheet
        wishlistId={wishlist.id}
        item={editorItem}
        open={editorOpen}
        onOpenChange={setEditorOpen}
        onSaved={handleSaved}
      />

      <AlertDialog
        open={Boolean(deleteItem)}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteItem(null);
        }}
      >
        <AlertDialogContent className="rounded-3xl sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-fraunces text-xl text-ink">
              Remove “{deleteItem?.name}”?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm leading-6 text-ink/60">
              {deleteItem && deleteItem.contributed > 0 ? (
                <>
                  {formatNaira(deleteItem.contributed)} has already been given
                  toward this item, so it can&apos;t be deleted: the money
                  ledger must keep resolving. You can still edit its name and
                  note.
                </>
              ) : (
                "This removes the item from the wishlist. This can't be undone."
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={deleting}
              className="h-10 rounded-lg px-4 text-sm font-semibold"
            >
              Keep it
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={
                deleting || Boolean(deleteItem && deleteItem.contributed > 0)
              }
              aria-busy={deleting}
              onClick={handleDelete}
              className="h-10 rounded-lg bg-rust px-4 text-sm font-semibold text-rust-foreground hover:bg-rust/90"
            >
              {deleting ? (
                <>
                  <Icons.spinner className="mr-2 h-4 w-4 animate-spin" />
                  Removing…
                </>
              ) : (
                "Remove item"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
