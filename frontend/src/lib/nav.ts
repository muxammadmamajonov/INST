/** Mobile-nav helper (#33). Is `pathname` a drill-down subpage — i.e. strictly
 *  deeper than one of the top-level tab `roots`? Used to hide the bottom tab bar
 *  on subpages so drill-downs (e.g. /me/installments/:id) rely on their own Back.
 *
 *  Fail-safe: ONLY paths clearly nested under a root count as subpages, so the
 *  persona home and any route we don't recognise keep the bar (never trapped).
 *  Nested roots are handled — /uz/me/installments stays a root even though it
 *  nests under the /uz/me home.
 */
export function isSubpagePath(pathname: string, roots: string[]): boolean {
  const norm = (p: string) => p.replace(/\/+$/, '');
  const path = norm(pathname);
  const normRoots = roots.map(norm);
  return !normRoots.includes(path) && normRoots.some((r) => path.startsWith(`${r}/`));
}
