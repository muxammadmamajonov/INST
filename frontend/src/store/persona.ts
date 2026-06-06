/** Pure persona resolution — the single source of truth for "which persona's UI
 *  does this user get, and where do they land?". Kept dependency-free (no zustand,
 *  no localStorage) so it's trivially unit-testable and shared by BOTH the session
 *  store (`resolvePersona`) and the router's `RequireAuth`/`PersonaGuard`, so the
 *  landing redirect and the per-route guard can never disagree (#58).
 */
import type { MeResponse, Persona } from '@/types';

/**
 * Resolve the persona for a user.
 *
 * Falls back to the user's FIRST tenant when `activeTenantId` is missing or stale
 * (a foreign id from another account on the same device, or a not-yet-set id right
 * after a fresh login/demo). Without that fallback a real owner whose
 * `activeTenantId` is null/foreign would resolve to `'client'` and get bounced to
 * the non-client page — the #58 bug.
 */
export function personaFor(
  me: MeResponse | null,
  activeTenantId: string | null,
  impersonating: boolean,
): Persona {
  if (!me) return 'client';
  // A platform admin who explicitly entered a tenant renders the tenant UI.
  if (impersonating && activeTenantId) return 'tenant';
  if (me.platformRole) return 'platform';
  const tenants = me.tenants ?? [];
  const effectiveId =
    activeTenantId && tenants.some((t) => t.id === activeTenantId)
      ? activeTenantId
      : tenants[0]?.id ?? null;
  const role = effectiveId ? tenants.find((t) => t.id === effectiveId)?.role ?? null : null;
  if (role === 'owner' || role === 'manager') return 'tenant';
  if (role === 'sales') return 'staff';
  return 'client';
}

/** The home route for a persona, locale-prefixed. */
export function personaHome(persona: Persona, locale: string): string {
  switch (persona) {
    case 'platform': return `/${locale}/platform/overview`;
    case 'tenant':   return `/${locale}/tenant/overview`;
    case 'staff':    return `/${locale}/staff/today`;
    default:         return `/${locale}/me/home`;
  }
}
