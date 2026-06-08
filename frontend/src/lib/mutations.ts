/** Mutations + query invalidation helpers. */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './api';
import { useSession } from '@/store/session';
import type { MeResponse } from '@/types';

// ── profile (self) ───────────────────────────────────────────────────────────

export interface ProfileUpdate {
  first_name?: string | null;
  last_name?: string | null;
  phone?: string | null;
  email?: string | null;
  birthdate?: string | null;
  gender?: string | null;
  locale?: string;
}

/** Self-service profile edit — PATCH /auth/me, then sync the session store. */
export function useUpdateProfile() {
  const qc = useQueryClient();
  const setMe = useSession((s) => s.setMe);
  return useMutation({
    mutationFn: (body: ProfileUpdate) =>
      api.patch<MeResponse>('/auth/me', body).then((r) => r.data),
    onSuccess: (data) => {
      setMe(data);
      qc.setQueryData(['me'], data);
    },
  });
}

// ── platform ───────────────────────────────────────────────────────────────

export function useCreateTenant() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; plan_code: string; locale?: string; contact_phone?: string; billing_email?: string }) =>
      api.post('/platform/tenants', body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['platform', 'tenants'] }),
  });
}

export interface PlatformBroadcastInput {
  title: string;
  body_uz: string;
  body_ru?: string;
  media_url?: string;
  button_label?: string;
  button_url?: string;
  segment: string;
}

/** Send a platform-wide (HQ) broadcast to a chosen user segment. */
export function useSendPlatformBroadcast() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: PlatformBroadcastInput) =>
      api.post('/platform/broadcasts', body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['platform', 'broadcasts'] }),
  });
}

export function useSetTenantStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/platform/tenants/${id}/status`, { status }).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['platform', 'tenants'] }),
  });
}

export interface AdminInviteLink {
  id: string;
  token: string;
  role: string;
  telegram_url: string;
  web_url: string;
  expires_at: string;
}

/** Mint a single-use, role-scoped admin invite link. */
export function useCreateAdminInvitation() {
  return useMutation({
    mutationFn: (body: { role: 'super_admin' | 'support'; expires_hours?: number }) =>
      api.post<AdminInviteLink>('/platform/admin-invitations', body).then((r) => r.data),
  });
}

export function useInviteAdmin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { telegram_id: number; role: string; first_name?: string }) =>
      api.post('/platform/admins', body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['platform', 'admins'] }),
  });
}

export function useUpdatePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ code, body }: { code: string; body: Record<string, unknown> }) =>
      api.patch(`/platform/plans/${code}`, body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['platform', 'plans'] }),
  });
}

export function useCreatePromo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { code: string; kind: 'percent' | 'fixed'; value: number; description?: string; max_uses?: number | null }) =>
      api.post('/platform/promos', body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['platform', 'promos'] }),
  });
}

export function useDeleteTenant() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/platform/tenants/${id}`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['platform', 'tenants'] }),
  });
}

/** Mint a fresh single-use owner-claim link for an existing tenant. */
export function useTenantOwnerInvite() {
  return useMutation({
    mutationFn: (tenantId: string) =>
      api.post(`/platform/tenants/${tenantId}/owner-invite`).then(
        (r) => r.data as { share_url: string; expires_hours: number },
      ),
  });
}

export function useTopupBalance() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, amount, note }: { id: string; amount: number; note?: string }) =>
      api.post(`/platform/tenants/${id}/balance`, { amount, note }).then((r) => r.data as { balance: number }),
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: ['platform', 'tenant-detail', v.id] });
      qc.invalidateQueries({ queryKey: ['platform', 'tenants'] });
    },
  });
}

export function useSetPlanOverrides() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: { price_monthly?: number | null; limits?: Record<string, number | null>; overage?: Record<string, { price: number; enabled: boolean; mode: 'soft' | 'hard' }> } }) =>
      api.put(`/platform/tenants/${id}/plan-overrides`, body).then((r) => r.data),
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: ['platform', 'tenant-detail', v.id] });
    },
  });
}

export function useSetTenantPlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, plan_code }: { id: string; plan_code: string }) =>
      api.post(`/platform/tenants/${id}/set-plan`, { plan_code }).then((r) => r.data),
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: ['platform', 'tenant-detail', v.id] });
      qc.invalidateQueries({ queryKey: ['platform', 'tenants'] });
    },
  });
}

export function useCreatePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { code: string; name_uz: string; name_ru: string; price_monthly?: number; max_active_installments?: number | null; is_active?: boolean }) =>
      api.post('/platform/plans', body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['platform', 'plans'] }),
  });
}

export function useDeletePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => api.delete(`/platform/plans/${code}`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['platform', 'plans'] }),
  });
}

export function useUpdatePromo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) =>
      api.patch(`/platform/promos/${id}`, body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['platform', 'promos'] }),
  });
}

export function useDeletePromo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/platform/promos/${id}`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['platform', 'promos'] }),
  });
}

export function useCreateAd() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; channel: string; status?: string; budget?: number; spent?: number; notes?: string | null }) =>
      api.post('/platform/ads', body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['platform', 'ads'] }),
  });
}

export function useUpdateAd() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) =>
      api.patch(`/platform/ads/${id}`, body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['platform', 'ads'] }),
  });
}

export function useDeleteAd() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/platform/ads/${id}`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['platform', 'ads'] }),
  });
}

export interface CategoryWrite {
  slug: string;
  name_uz: string;
  name_ru: string;
  icon_emoji?: string | null;
  icon_url?: string | null;
  attribute_schema?: import('./catalogSchema').AttrField[];
  identifier_schema?: import('./catalogSchema').IdField[];
  sort_order?: number;
  is_active?: boolean;
}

export function useUpdateCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: CategoryWrite }) =>
      api.patch(`/catalog/categories/${id}`, body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['catalog'] }),
  });
}

export function useUpdateBrand() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: { category_ids: string[]; slug: string; name: string; logo_url?: string | null } }) =>
      api.patch(`/catalog/brands/${id}`, body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['catalog'] }),
  });
}

export function useUpdateCatalogModel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) =>
      api.patch(`/catalog/models/${id}`, body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['catalog'] }),
  });
}

export function useUpdateAdmin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: { role?: string; is_active?: boolean } }) =>
      api.patch(`/platform/admins/${id}`, body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['platform', 'admins'] }),
  });
}

export function useRemoveAdmin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/platform/admins/${id}`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['platform', 'admins'] }),
  });
}

export function useCreateReferral() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { notes?: string | null }) =>
      api.post('/platform/referrals', body).then((r) => r.data as { id: string; share_url: string }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['platform', 'referrals'] }),
  });
}

export function useDeleteReferral() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/platform/referrals/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['platform', 'referrals'] }),
  });
}

export function useClearAudit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.delete('/platform/audit').then((r) => r.data as { deleted: number }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['platform', 'audit'] }),
  });
}

export function useReviewTopup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'reject' }) =>
      api.post(`/platform/topups/${id}/${action}`).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['platform', 'topups'] });
      qc.invalidateQueries({ queryKey: ['platform', 'tenants'] });
      qc.invalidateQueries({ queryKey: ['platform', 'tenant-detail'] });
    },
  });
}

export function usePutSetting() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ key, value, description }: { key: string; value: unknown; description?: string }) =>
      api.put(`/platform/settings/${key}`, { value, description }).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['platform', 'settings'] }),
  });
}

// ── tenant: customers ──────────────────────────────────────────────────────

export interface CustomerWrite {
  full_name: string;
  phone: string;
  secondary_phone?: string | null;
  passport_series?: string | null;
  passport_number?: string | null;
  jshshir?: string | null;
  birthdate?: string | null;
  address?: string | null;
  notes?: string | null;
  telegram_id?: number | null;
  employment_place?: string | null;
  monthly_income?: number | null;
  mehnat_daftarchasi_photo_urls?: string[];
}

export interface CustomerInvite { token: string; url: string }

export function useCreateCustomer() {
  const qc = useQueryClient();
  return useMutation({
    // POST returns the customer dict PLUS a one-time `invite` link minted on create.
    mutationFn: (body: CustomerWrite) =>
      api.post('/tenant/customers', body).then((r) => r.data as { id: string; invite?: CustomerInvite } & Record<string, unknown>),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tenant', 'customers'] }),
  });
}

/** Re-issue a one-time join invite for an existing customer. */
export function useResendCustomerInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api.post(`/tenant/customers/${id}/invite`).then((r) => r.data as CustomerInvite),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tenant', 'customers'] }),
  });
}

export function useUpdateCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: Partial<CustomerWrite> & { status?: string } }) =>
      api.patch(`/tenant/customers/${id}`, body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tenant', 'customers'] }),
  });
}

export function useDeleteCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/tenant/customers/${id}`).then((r) => r.data),
    // Refresh on settle (success OR error) so a row that's already gone on the
    // server (404) can't linger in the list and trigger repeat "not found"s.
    onSettled: () => qc.invalidateQueries({ queryKey: ['tenant', 'customers'] }),
  });
}

/** Flip a self-onboarded customer from `pending` to `active`. Owner / manager only. */
export function useApproveCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post(`/tenant/customers/${id}/approve`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tenant', 'customers'] }),
  });
}

/** Reject a self-onboarded customer — flips them to `blocked`. */
export function useRejectCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post(`/tenant/customers/${id}/reject`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tenant', 'customers'] }),
  });
}

// ── tenant: guarantors (kafil) ───────────────────────────────────────────────

export interface GuarantorWrite {
  full_name: string;
  phone: string;
  passport_series?: string | null;
  passport_number?: string | null;
  jshshir?: string | null;
  relationship?: string | null;
  telegram_id?: number | null;
  address?: string | null;
  photo_urls?: string[];
}

export function useCreateGuarantor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: GuarantorWrite) => api.post('/tenant/guarantors', body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tenant', 'guarantors'] }),
  });
}

export function useUpdateGuarantor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: Partial<GuarantorWrite> }) =>
      api.patch(`/tenant/guarantors/${id}`, body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tenant', 'guarantors'] }),
  });
}

export function useDeleteGuarantor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/tenant/guarantors/${id}`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tenant', 'guarantors'] }),
  });
}

// ── tenant: products ───────────────────────────────────────────────────────

export interface ProductWrite {
  name_uz: string;
  name_ru?: string | null;
  sku?: string | null;
  category?: string | null;
  brand?: string | null;
  catalog_model_id?: string | null;
  base_price: number;
  cost_price?: number | null;
  stock?: number | null;
  min_stock_level?: number | null;
  description_uz?: string | null;
  description_ru?: string | null;
  attributes?: Record<string, unknown> | null;
  photo_urls?: string[];
  is_active?: boolean;
}

export function useCreateProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ProductWrite) => api.post('/tenant/products', body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tenant', 'products'] }),
  });
}

export function useUpdateProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: Partial<ProductWrite> }) =>
      api.patch(`/tenant/products/${id}`, body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tenant', 'products'] }),
  });
}

export function useDeleteProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/tenant/products/${id}`).then((r) => r.data),
    onSettled: () => qc.invalidateQueries({ queryKey: ['tenant', 'products'] }),
  });
}

// ── tenant: installments + payments ────────────────────────────────────────

export interface InstallmentItemWrite {
  product_id?: string | null;
  catalog_model_id?: string | null;
  product_name_snapshot: string;
  variant_label?: string | null;
  serial_number?: string | null;
  qty?: number;
  unit_price: number;
}

export interface InstallmentWrite {
  customer_id: string;
  months: number;
  down_payment?: number;
  interest_rate?: number | null;
  /** Financing model — falls back to the tenant default server-side when omitted. */
  calc_formula?: 'none' | 'markup' | 'annuity' | 'differentiated' | null;
  markup_pct?: number | null;
  start_date?: string | null;
  items: InstallmentItemWrite[];
  guarantor_ids?: string[];
  notes?: string | null;
}

export function useCreateInstallment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: InstallmentWrite) => api.post('/tenant/installments', body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tenant', 'installments'] }),
  });
}

export function useUpdateInstallment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: { status?: string; notes?: string | null; next_due_date?: string | null } }) =>
      api.patch(`/tenant/installments/${id}`, body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tenant', 'installments'] }),
  });
}

export function useDeleteInstallment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/tenant/installments/${id}`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tenant', 'installments'] }),
  });
}

export interface RemindResult { sent: boolean; channel: 'telegram' | null; phone: string }
export function useRemindInstallment() {
  return useMutation({
    mutationFn: (id: string) =>
      api.post<RemindResult>(`/tenant/installments/${id}/remind`).then((r) => r.data),
  });
}

function invalidateInstallments(qc: ReturnType<typeof useQueryClient>, id?: string) {
  qc.invalidateQueries({ queryKey: ['tenant', 'installments'] });
  if (id) qc.invalidateQueries({ queryKey: ['tenant', 'installment', id] });
}

export function useCancelInstallment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api.post(`/tenant/installments/${id}/cancel`, { reason }).then((r) => r.data),
    onSuccess: (_d, v) => invalidateInstallments(qc, v.id),
  });
}

export function useRescheduleInstallment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, add_months, next_due_date }: { id: string; add_months?: number; next_due_date?: string | null }) =>
      api.post(`/tenant/installments/${id}/reschedule`, { add_months, next_due_date }).then((r) => r.data),
    onSuccess: (_d, v) => invalidateInstallments(qc, v.id),
  });
}

export interface InstallmentWriteBody {
  customer_id: string;
  months: number;
  down_payment: number;
  interest_rate: number | null;
  start_date: string | null;
  notes: string | null;
  guarantor_ids: string[];
  items: InstallmentItemWrite[];
}
export function useReplaceInstallment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: InstallmentWriteBody }) =>
      api.put(`/tenant/installments/${id}`, body).then((r) => r.data),
    onSuccess: (_d, v) => invalidateInstallments(qc, v.id),
  });
}

export function useMarkNotificationsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post('/me/notifications/read').then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['me', 'notifications'] }),
  });
}

export interface RecordPaymentBody {
  installment_id: string;
  amount: number;
  method: string;
  receipt_image_url?: string | null;
  mark_approved?: boolean;
}
export function useRecordTenantPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: RecordPaymentBody) => api.post('/tenant/payments', body).then((r) => r.data),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ['tenant', 'installments'] });
      qc.invalidateQueries({ queryKey: ['tenant', 'installment', vars.installment_id] });
      qc.invalidateQueries({ queryKey: ['tenant', 'payments'] });
    },
  });
}

export function useApprovePayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post(`/tenant/payments/${id}/approve`).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tenant', 'payments'] });
      qc.invalidateQueries({ queryKey: ['tenant', 'installments'] });
      qc.invalidateQueries({ queryKey: ['tenant', 'overview'] });
    },
  });
}

export function useRejectPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post(`/tenant/payments/${id}/reject`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tenant', 'payments'] }),
  });
}

export interface BroadcastCreateIn {
  title: string;
  body_uz: string;
  body_ru?: string | null;
  media_url?: string | null;
  button_label?: string | null;
  button_url?: string | null;
  target?: 'all' | 'active';
}

export function useCreateBroadcast() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: BroadcastCreateIn) => api.post('/tenant/broadcasts', body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tenant', 'broadcasts'] }),
  });
}

export function useDeleteBroadcast() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/tenant/broadcasts/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tenant', 'broadcasts'] }),
  });
}

// ── tenant: settings + staff ───────────────────────────────────────────────

import type { TenantSettingsBundle } from './queries';

export function usePatchTenantSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<TenantSettingsBundle>) =>
      api.patch<TenantSettingsBundle>('/tenant/settings', body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tenant', 'settings'] }),
  });
}

export interface RiskReportWrite {
  customer_id: string;
  severity?: 'fraud_reported' | 'charged_off';
  note?: string;
}

/** Manually flag a customer in the cross-tenant risk network (Round 23). */
export function useReportRisk() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: RiskReportWrite) =>
      api.post<{ ok: boolean; created: boolean; signal_id: string | null }>(
        '/tenant/risk/report', body,
      ).then((r) => r.data),
    onSuccess: (_d, vars) =>
      qc.invalidateQueries({ queryKey: ['tenant', 'risk', 'score', vars.customer_id] }),
  });
}

export function useInviteStaff() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { telegram_id: number; role: 'manager' | 'sales'; first_name?: string }) =>
      api.post('/tenant/staff', body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tenant', 'staff'] }),
  });
}

export function useUpdateStaff() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: { role?: string; is_active?: boolean } }) =>
      api.patch(`/tenant/staff/${id}`, body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tenant', 'staff'] }),
  });
}

export function useRevokeStaff() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/tenant/staff/${id}`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tenant', 'staff'] }),
  });
}

// ── tenant: invitations (customer + staff onboarding via one-shot links) ───

export function useCreateInvitation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      kind: 'customer' | 'staff' | 'guarantor';
      role?: 'owner' | 'manager' | 'sales' | 'accountant' | 'custom';
      preset?: Record<string, unknown>;
      expires_hours?: number;
    }) => api.post('/tenant/invitations', body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tenant', 'invitations'] }),
  });
}

export function useRevokeInvitation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/tenant/invitations/${id}`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tenant', 'invitations'] }),
  });
}

export function useActivateTenantBot() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { bot_token: string }) =>
      api.post<{ ok: boolean; bot_username: string }>('/tenant/settings/bot/activate', body)
         .then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tenant', 'settings'] }),
  });
}

export function useDeactivateTenantBot() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post('/tenant/settings/bot/deactivate').then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tenant', 'settings'] }),
  });
}

// ── platform: catalog management ───────────────────────────────────────────

export function useCreateCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CategoryWrite) =>
      api.post('/catalog/categories', body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['catalog'] }),
  });
}

type BrandWrite = { category_ids: string[]; slug: string; name: string; logo_url?: string | null; sort_order?: number; is_active?: boolean };

export function useCreateBrand() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: BrandWrite) => api.post('/catalog/brands', body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['catalog'] }),
  });
}

type ModelWrite = {
  brand_id: string; category_id: string; slug: string; name: string;
  release_year?: number | null; image_url?: string | null;
  attributes_template?: Record<string, string[]>;
  sort_order?: number; is_active?: boolean;
};

export function useCreateCatalogModel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ModelWrite) => api.post('/catalog/models', body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['catalog'] }),
  });
}

export interface ModelProposeBody {
  brand_id: string;
  category_id: string;
  name: string;
  release_year?: number | null;
  attributes_template?: Record<string, string[]>;
}

/** A tenant proposes a model missing from the global catalog. Tenant-scoped. */
export function useProposeModel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ModelProposeBody) => api.post('/catalog/models/propose', body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['catalog', 'models'] }),
  });
}

export function useDeleteCatalogCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/catalog/categories/${id}`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['catalog'] }),
  });
}

export function useDeleteCatalogBrand() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/catalog/brands/${id}`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['catalog'] }),
  });
}

export function useDeleteCatalogModel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/catalog/models/${id}`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['catalog'] }),
  });
}

type ColorWrite = { slug: string; name_uz: string; name_ru: string; hex?: string | null; sort_order?: number; is_active?: boolean };

export function useCreateColor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ColorWrite) => api.post('/catalog/colors', body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['catalog', 'colors'] }),
  });
}

export function useUpdateColor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: ColorWrite }) =>
      api.patch(`/catalog/colors/${id}`, body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['catalog', 'colors'] }),
  });
}

export function useDeleteColor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/catalog/colors/${id}`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['catalog', 'colors'] }),
  });
}
