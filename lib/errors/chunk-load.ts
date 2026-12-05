const RELOAD_KEY = "refreeg:chunk-reload-at";

// A page that fails again this soon after a reload is not just stale.
const RELOAD_COOLDOWN_MS = 60_000;

// What a tab running one build says when it meets files from another.
const STALE_BUILD_MESSAGES = [
  /Loading (CSS )?chunk \S+ failed/i,
  /Failed to fetch dynamically imported module/i,
  /Importing a module script failed/i,
  // webpack's require finding no module: Chrome, Firefox, Safari.
  /Cannot read properties of undefined \(reading 'call'\)/,
  /can't access property "call", \w+\[\w+\] is undefined/,
  /undefined is not an object \(evaluating '\w+\[\w+\]\.call'\)/,
];

export const errorMessageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

export function isChunkLoadError(error: unknown): boolean {
  if (error instanceof Error && error.name === "ChunkLoadError") return true;
  const message = errorMessageOf(error);
  return STALE_BUILD_MESSAGES.some((pattern) => pattern.test(message));
}

export function reloadOnceForStaleChunk(
  error: unknown,
  reload = () => window.location.reload(),
): boolean {
  if (!isChunkLoadError(error)) return false;
  try {
    const reloadedAt = Number(sessionStorage.getItem(RELOAD_KEY));
    if (Date.now() - reloadedAt < RELOAD_COOLDOWN_MS) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    // Without storage a reload could loop, so leave the error on screen.
    return false;
  }
  reload();
  return true;
}
