/** Session store — current user, active tenant, persona resolution. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { MeResponse, Persona, TenantRole } from '@/types';

interface SessionState {
  me: MeResponse | null;
  activeTenantId: string | null;
  /** A platform super-admin is viewing a tenant's dashboard for support. */
  impersonating: boolean;
  impersonatingName: string | null;
  setMe: (me: MeResponse | null) => void;
  setActiveTenant: (id: string | null) => void;
  enterTenant: (id: string, name: string) => void;
  exitTenant: () => void;
  /** Resolve the persona we should render the UI for. */
  resolvePersona: () => Persona;
  /** Role inside the currently active tenant, if any. */
  activeRole: () => TenantRole | null;
  /** True only for a platform super-admin. Support is read-only: the backend
   *  enforces this (403 on mutations); the UI hides destructive controls. */
  canManagePlatform: () => boolean;
  reset: () => void;
}

export const useSession = create<SessionState>()(
  persist(
    (set, get) => ({
      me: null,
      activeTenantId: null,
      impersonating: false,
      impersonatingName: null,
      setMe: (me) => set((s) => {
        // Keep the persisted active tenant ONLY if it still belongs to this
        // user; otherwise fall back to their first tenant. A stale/foreign id
        // (another account on the same device, or a non-clean exit) would
        // otherwise make activeRole() return null and resolvePersona() demote a
        // real owner to 'client' — landing them on the non-client page. (#58)
        // Platform-admin impersonation is exempt: its activeTenantId points to a
        // tenant the admin is intentionally not a member of.
        const tenants = me?.tenants ?? [];
        const current = s.activeTenantId;
        const keep = s.impersonating
          ? current
          : (current && tenants.some((t) => t.id === current))
            ? current
            : tenants[0]?.id ?? null;
        return { me, activeTenantId: keep };
      }),
      setActiveTenant: (id) => set({ activeTenantId: id }),
      enterTenant: (id, name) => set({ activeTenantId: id, impersonating: true, impersonatingName: name }),
      exitTenant: () => set({ activeTenantId: null, impersonating: false, impersonatingName: null }),
      resolvePersona: () => {
        const me = get().me;
        if (!me) return 'client';
        // A platform admin who explicitly entered a tenant renders the tenant UI.
        if (get().impersonating && get().activeTenantId) return 'tenant';
        if (me.platformRole) return 'platform';
        const role = get().activeRole();
        if (role === 'owner' || role === 'manager') return 'tenant';
        if (role === 'sales') return 'staff';
        return 'client';
      },
      activeRole: () => {
        const me = get().me;
        const id = get().activeTenantId;
        if (!me || !id) return null;
        return me.tenants.find((t) => t.id === id)?.role ?? null;
      },
      canManagePlatform: () => get().me?.platformRole === 'super_admin',
      reset: () => set({ me: null, activeTenantId: null, impersonating: false, impersonatingName: null }),
    }),
    {
      // IMPORTANT: a separate key — `muddato.session` is reserved for the raw
      // JWT (see api.ts). If we shared the key, zustand's persisted state
      // object ({"state":{...},"version":0}) would clobber the token on every
      // store update — sending unparseable garbage as the Bearer and causing
      // /api/auth/me to return 401 "invalid_token" on every request.
      name: 'muddato.persist',
      partialize: (s) => ({ activeTenantId: s.activeTenantId, impersonating: s.impersonating, impersonatingName: s.impersonatingName }),
    },
  ),
);
