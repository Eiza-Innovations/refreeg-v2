/**
 * A single slash, not followed by another slash or a backslash, and no control
 * characters: browsers read `/\host` and `/<tab>/host` as another site.
 */
const SAME_SITE_PATH = /^\/(?![/\\])[^\x00-\x1f]*$/;

/** The target if it is a same-site path, otherwise null. */
export function safeRedirect(target?: string | null): string | null {
  return target && SAME_SITE_PATH.test(target) ? target : null;
}
