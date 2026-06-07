/** Sanitize a post-login redirect target to a root-relative in-app path,
 *  blocking open-redirects (#156). Anything that could leave the origin —
 *  protocol-relative (`//host`), backslash tricks (`/\host`, which browsers
 *  normalise to `//host`), absolute URLs, or `scheme:` injections — falls back
 *  to a safe default. */
export function safeInternalPath(next: string | null | undefined, fallback = '/app'): string {
  if (typeof next !== 'string' || next.length === 0) return fallback;
  // Must be a single-slash root-relative path. Reject '//' and '/\\'.
  if (next[0] !== '/' || next[1] === '/' || next[1] === '\\') return fallback;
  return next;
}
