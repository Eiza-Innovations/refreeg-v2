import { Heading, P, Span } from "@/components/marketing/Typography";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import type { ProofMediaEntry, ProofTimelineProps } from "@/types/proof-types";
import { ProofMediaGallery } from "./proof-media-gallery";

export function ProofTimeline({ updates, action }: ProofTimelineProps) {
  if (updates.length === 0 && !action) return null;

  return (
    <section className="mt-8 rounded-2xl border border-hairline bg-surface p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Heading as="h2" size="panel" className="font-medium">
            Updates &amp; proof
          </Heading>
          <P className="mt-1 text-ink/60 md:text-sm">
            Verified fund-use updates from the organizer - proof, not promises.
          </P>
        </div>
        {action}
      </div>

      {updates.length === 0 && (
        <EmptyState className="mt-6" title="No approved updates yet" />
      )}

      <ol className="mt-6 space-y-8 border-l border-hairline pl-6">
        {updates.map((update) => {
          const media = (update.media as unknown as ProofMediaEntry[]) ?? [];
          const date =
            typeof update.created_at === "string"
              ? new Date(update.created_at)
              : update.created_at;

          return (
            <li key={update.id} className="relative">
              <span className="absolute -left-[31px] top-1 h-2.5 w-2.5 rounded-full bg-forest ring-4 ring-forest/20" />
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">
                  {update.milestone
                    ? `${update.milestone}% milestone`
                    : "Proof of impact"}
                </Badge>
                <Span className="text-xs text-ink/50">
                  {new Date(update.created_at).toLocaleString("en-GB", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </Span>
              </div>
              <P className="mt-2 whitespace-pre-line text-sm md:text-sm leading-6 text-ink/70">
                {update.description}
              </P>
              <ProofMediaGallery media={media} />
            </li>
          );
        })}
      </ol>
    </section>
  );
}
