/** Session store — current user, active tenant, persona resolution. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
export const useSession = create()(persist((set, get) => ({
    me: null,
    activeTenantId: null,
    setMe: (me) => set({ me, activeTenantId: get().activeTenantId ?? me?.tenants?.[0]?.id ?? null }),
    setActiveTenant: (id) => set({ activeTenantId: id }),
    resolvePersona: () => {
        const me = get().me;
        if (!me)
            return 'client';
        if (me.platformRole)
            return 'platform';
        const role = get().activeRole();
        if (role === 'owner' || role === 'manager')
            return 'tenant';
        if (role === 'sales')
            return 'staff';
        return 'client';
    },
    activeRole: () => {
        const me = get().me;
        const id = get().activeTenantId;
        if (!me || !id)
            return null;
        return me.tenants.find((t) => t.id === id)?.role ?? null;
    },
    reset: () => set({ me: null, activeTenantId: null }),
}), { name: 'muddato.session', partialize: (s) => ({ activeTenantId: s.activeTenantId }) }));
