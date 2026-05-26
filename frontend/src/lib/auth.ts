import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Membership, Principal, TokenResponse } from "./types";

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  principal: Principal | null;
  memberships: Membership[];
  activeTenantId: string | null; // for platform impersonation / multi-tenant owner
  setAuth: (t: TokenResponse) => void;
  setActiveTenant: (id: string | null) => void;
  logout: () => void;
}

export const useAuth = create<AuthState>()(
  persist(
    (set) => ({
      accessToken: null,
      refreshToken: null,
      principal: null,
      memberships: [],
      activeTenantId: null,
      setAuth: (t) =>
        set({
          accessToken: t.access_token,
          refreshToken: t.refresh_token,
          principal: t.principal,
          memberships: t.memberships ?? [],
          activeTenantId: t.principal.tenant_id ?? null,
        }),
      setActiveTenant: (id) => set({ activeTenantId: id }),
      logout: () =>
        set({ accessToken: null, refreshToken: null, principal: null, memberships: [], activeTenantId: null }),
    }),
    {
      name: "isaas-auth",
      // Do NOT persist activeTenantId: a platform owner must always start on
      // their own super-admin panel, never stuck in a previous impersonation.
      partialize: (s) => ({
        accessToken: s.accessToken,
        refreshToken: s.refreshToken,
        principal: s.principal,
        memberships: s.memberships,
      }),
    }
  )
);
