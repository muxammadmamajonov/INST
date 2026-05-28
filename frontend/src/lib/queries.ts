/** Centralised TanStack Query hooks for the Muddato API. */
import { useQuery } from '@tanstack/react-query';
import { api } from './api';

export interface PlatformOverview {
  tenants_total: number;
  tenants_by_status: { active: number; demo: number; suspended: number; blocked: number };
  active_installments: number;
  pending_receipts: number;
  mrr_estimate_uzs: number;
}

export function usePlatformOverview() {
  return useQuery({
    queryKey: ['platform', 'overview'],
    queryFn: async () => (await api.get<PlatformOverview>('/platform/overview')).data,
    staleTime: 30_000,
  });
}

export interface TenantRow {
  id: string;
  slug: string;
  name: string;
  status: 'active' | 'demo' | 'suspended' | 'blocked';
  plan_code: 'trial' | 'lite' | 'pro' | 'custom';
  locale: string;
  contact_phone: string | null;
  created_at: string;
}

export function usePlatformTenants(params?: { status?: string; limit?: number }) {
  return useQuery({
    queryKey: ['platform', 'tenants', params],
    queryFn: async () => {
      const { data } = await api.get<{ items: TenantRow[]; total: number }>('/platform/tenants', {
        params,
      });
      return data;
    },
    staleTime: 15_000,
  });
}

export interface PlanRow {
  id: string;
  code: 'trial' | 'lite' | 'pro' | 'custom';
  name_uz: string;
  name_ru: string;
  description_uz: string | null;
  description_ru: string | null;
  price_monthly: number;
  max_active_installments: number | null;
  features: Record<string, unknown>;
  is_active: boolean;
}

export function usePlatformPlans() {
  return useQuery({
    queryKey: ['platform', 'plans'],
    queryFn: async () => (await api.get<{ items: PlanRow[] }>('/platform/plans')).data.items,
    staleTime: 60_000,
  });
}
