/** Safe S3 file name; ".." is collapsed because key ownership checks reject it. */
export function sanitizeFilename(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/\.{2,}/g, ".");
}
