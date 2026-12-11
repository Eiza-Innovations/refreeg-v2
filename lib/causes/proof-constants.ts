import type { ProofMediaEntry } from "@/types/proof-types";

export const PROOF_MILESTONES = [25, 50, 75, 100] as const;

export function parseProofMilestone(
  raw: unknown,
): { ok: true; milestone: number | null } | { ok: false; error: string } {
  if (raw === undefined || raw === null || raw === "" || raw === "general") {
    return { ok: true, milestone: null };
  }
  const numeric = typeof raw === "number" ? raw : Number(String(raw).trim());
  if (
    Number.isInteger(numeric) &&
    (PROOF_MILESTONES as readonly number[]).includes(numeric)
  ) {
    return { ok: true, milestone: numeric };
  }
  return {
    ok: false,
    error: `Milestone must be one of ${PROOF_MILESTONES.join(", ")}.`,
  };
}
export const MIN_PROOF_DESCRIPTION = 20;
export const MAX_PROOF_FILES = 10;
export const MAX_PROOF_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_PROOF_DOC_BYTES = 20 * 1024 * 1024;
export const MAX_PROOF_VIDEO_BYTES = 100 * 1024 * 1024;

export const PROOF_MEDIA_FOLDER = {
  image: "images",
  video: "videos",
  document: "documents",
} as const;

export function mediaKind(mime: string): "image" | "video" | "document" | null {
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime === "application/pdf") return "document";
  return null;
}

/** The stored media entry for an uploaded key; its folder says what it is. */
export function toProofMedia(key: string, name?: unknown): ProofMediaEntry {
  const folder = key.split("/")[4];
  return {
    type:
      folder === PROOF_MEDIA_FOLDER.video
        ? "video"
        : folder === PROOF_MEDIA_FOLDER.document
          ? "document"
          : "image",
    url: key,
    name:
      typeof name === "string" && name
        ? name
        : (key.split("/").pop() ?? "file"),
  };
}
