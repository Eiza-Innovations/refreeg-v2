import { useRef } from "react";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Label } from "@/components/ui/label";
import { useObjectUrls } from "@/hooks/use-object-urls";
import { MAX_PROOF_FILES } from "@/lib/causes/proof-constants";
import type { ProofFilesFieldProps } from "@/types/proof-types";
import { ProofFilePreview } from "./proof-file-preview";

const ACCEPT =
  "image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime,application/pdf";

export function ProofFilesField({
  files,
  error,
  onPick,
  onRemove,
}: ProofFilesFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const urls = useObjectUrls(files);

  return (
    <div className="space-y-1">
      <Label htmlFor="proof-files">Proof (photos, video, documents)</Label>
      <Button
        type="button"
        variant="surface"
        onClick={() => inputRef.current?.click()}
        className="h-auto w-full flex-col gap-1 whitespace-normal rounded-xl border-2 border-dashed py-6"
      >
        <Upload className="h-5 w-5" />
        Click to upload: images, video or PDF ({files.length}/{MAX_PROOF_FILES})
      </Button>
      <input
        id="proof-files"
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPT}
        className="hidden"
        onChange={(e) => {
          const picked = Array.from(e.target.files ?? []);
          e.target.value = "";
          onPick(picked);
        }}
      />
      <FieldError message={error} />

      {files.length > 0 && (
        <div className="grid grid-cols-3 gap-2 pt-2 sm:grid-cols-4">
          {files.map((file, index) => (
            <ProofFilePreview
              key={`${file.name}-${index}`}
              file={file}
              url={urls[index]}
              onRemove={() => onRemove(index)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
