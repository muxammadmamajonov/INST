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

// ── tenant ──────────────────────────────────────────────────────────────────

export interface TenantOverview {
  tenant: { id: string; name: string; status: string };
  debt_total_uzs: number;
  overdue_uzs: number;
  due_today_uzs: number;
  pending_receipts: number;
  installments_by_status: Record<string, number>;
}

export function useTenantOverview() {
  return useQuery({
    queryKey: ['tenant', 'overview'],
    queryFn: async () => (await api.get<TenantOverview>('/tenant/overview')).data,
    staleTime: 30_000,
  });
}

export interface CustomerRow {
  id: string;
  full_name: string;
  phone: string;
  secondary_phone: string | null;
  passport_id: string | null;
  address: string | null;
  status: 'active' | 'blocked';
  telegram_id: number | null;
  created_at: string;
}

export function useTenantCustomers() {
  return useQuery({
    queryKey: ['tenant', 'customers'],
    queryFn: async () => (await api.get<{ items: CustomerRow[]; total: number }>('/tenant/customers')).data,
    staleTime: 15_000,
  });
}

export interface InstallmentRow {
  id: string;
  reference: string | null;
  customer_id: string;
  status: 'draft' | 'active' | 'overdue' | 'completed' | 'cancelled';
  total_amount: number;
  down_payment: number;
  principal: number;
  months: number;
  monthly_amount: number;
  paid_count: number;
  paid_amount: number;
  start_date: string | null;
  next_due_date: string | null;
}

export function useTenantInstallments() {
  return useQuery({
    queryKey: ['tenant', 'installments'],
    queryFn: async () => (await api.get<{ items: InstallmentRow[]; total: number }>('/tenant/installments')).data,
    staleTime: 15_000,
  });
}

export interface PaymentRow {
  id: string;
  installment_id: string;
  customer_id: string;
  amount: number;
  method: 'cash' | 'card' | 'click' | 'payme' | 'transfer';
  status: 'pending' | 'approved' | 'rejected' | 'refunded';
  receipt_image_url: string | null;
  paid_at: string | null;
  created_at: string;
}

export function useTenantPayments() {
  return useQuery({
    queryKey: ['tenant', 'payments'],
    queryFn: async () => (await api.get<{ items: PaymentRow[]; total: number }>('/tenant/payments')).data,
    staleTime: 15_000,
  });
}

// ── platform: admins / audit / promos / ads / referrals / settings ─────────

export interface AdminRow {
  id: string; telegram_id: number; telegram_username: string | null;
  first_name: string | null; last_name: string | null;
  platform_role: string; is_active: boolean;
  last_seen_at: string | null; created_at: string;
}
export function usePlatformAdmins() {
  return useQuery({
    queryKey: ['platform', 'admins'],
    queryFn: async () => (await api.get<{ items: AdminRow[] }>('/platform/admins')).data.items,
    staleTime: 60_000,
  });
}

export interface AuditRow {
  id: string; tenant_id: string | null; actor_user_id: string | null;
  action: string; entity_type: string | null; entity_id: string | null;
  ip: string | null; created_at: string;
}
export function usePlatformAudit() {
  return useQuery({
    queryKey: ['platform', 'audit'],
    queryFn: async () => (await api.get<{ items: AuditRow[]; total: number }>('/platform/audit')).data,
    staleTime: 30_000,
  });
}

export interface PromoRow {
  id: string; code: string; description: string | null;
  kind: 'percent' | 'fixed'; value: number;
  max_uses: number | null; used_count: number;
  valid_from: string | null; valid_until: string | null; is_active: boolean;
}
export function usePlatformPromos() {
  return useQuery({
    queryKey: ['platform', 'promos'],
    queryFn: async () => (await api.get<{ items: PromoRow[] }>('/platform/promos')).data.items,
    staleTime: 30_000,
  });
}

export interface AdRow {
  id: string; name: string; channel: string; status: string;
  budget: number; spent: number; leads_count: number; converted_tenants: number;
  started_at: string | null; ended_at: string | null;
}
export function usePlatformAds() {
  return useQuery({
    queryKey: ['platform', 'ads'],
    queryFn: async () => (await api.get<{ items: AdRow[] }>('/platform/ads')).data.items,
    staleTime: 30_000,
  });
}

export interface ReferralRow {
  id: string; referrer_user_id: string; referee_tenant_id: string | null;
  status: string; credit_amount: number; notes: string | null; created_at: string;
}
export function usePlatformReferrals() {
  return useQuery({
    queryKey: ['platform', 'referrals'],
    queryFn: async () => (await api.get<{ items: ReferralRow[] }>('/platform/referrals')).data.items,
    staleTime: 60_000,
  });
}

export interface SettingRow { key: string; value: unknown; description: string | null }
export function usePlatformSettings() {
  return useQuery({
    queryKey: ['platform', 'settings'],
    queryFn: async () => (await api.get<{ items: SettingRow[] }>('/platform/settings')).data.items,
    staleTime: 60_000,
  });
}
