import { FileText, X } from "lucide-react";
import { Span } from "@/components/marketing/Typography";
import { Button } from "@/components/ui/button";
import { mediaKind } from "@/lib/causes/proof-constants";
import type { ProofFilePreviewProps } from "@/types/proof-types";

export function ProofFilePreview({
  file,
  url,
  onRemove,
}: ProofFilePreviewProps) {
  const kind = mediaKind(file.type);

  return (
    <div className="relative aspect-square overflow-hidden rounded-lg border border-hairline bg-surface">
      {kind === "image" && url && (
        // Local object URL: next/image cannot optimise it.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={file.name} className="h-full w-full object-cover" />
      )}
      {kind === "video" && url && (
        <video
          src={url}
          className="h-full w-full object-cover"
          muted
          autoPlay
          loop
        />
      )}
      {kind === "document" && (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-center">
          <FileText className="h-5 w-5 text-rust" />
          <Span className="line-clamp-2 break-all text-[10px] text-ink/70">
            {file.name}
          </Span>
        </div>
      )}
      <Button
        type="button"
        variant="ink"
        size="bare"
        onClick={onRemove}
        aria-label={`Remove ${file.name}`}
        className="absolute right-1 top-1 h-5 w-5 rounded-full"
      >
        <X className="h-3 w-3" />
      </Button>
    </div>
  );
}
